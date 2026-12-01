import { hashSync } from "bcryptjs";
import { prisma } from "@/lib/db";
import { can, canViewAllLeads, isAdmin } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto-secret";
import { slugify } from "@/lib/format";
import { toDbSource } from "@/lib/map";
import { resetAssignmentCounts, validateShares } from "@/lib/assignment";
import { createManualLead, lookupManualDuplicate, processWebsiteEvent, saveCustomValues } from "@/lib/ingest";
import { inspectStoredPageToken, processMetaEvent } from "@/lib/meta";
import { sendMail } from "@/lib/mail";
import { sendQuotationMail } from "@/lib/quotation-send";
import { normalizeEmails } from "@/lib/quotation-cc";
import { normalizeQuotationCopy } from "@/lib/quotation-copy";
import {
  cancelScheduledFollowups,
  onLeadStageChanged,
  saveFollowupConfig,
  sendTestFollowupEmail,
  sendWelcomeEmail,
} from "@/lib/quotation-followups";
import type { StageFollowupConfig } from "@/lib/quotation-followups-shared";
import { encodeQuoteOptions, parseQuoteOptions, type QuoteOptions } from "@/lib/quotation-view";
import { cleanGroupName, inactiveFieldGroupsFrom } from "@/lib/field-groups";
import { isBuiltinSource } from "@/lib/sources";
import { parseOptionalDate } from "@/lib/todos";
import type {
  ActivityStatus,
  ActivityType,
  AppSettings,
  AssignmentShare,
  CustomField,
  EmailTemplate,
  FieldType,
  Lead,
  Permissions,
  QuotationItem,
  QuotationStatus,
  Stage,
  StageKind,
  TodoStatus,
  User,
} from "@/lib/types";

function isMaskedSecret(value?: string) {
  return !value || /^•+$/.test(value.trim());
}

function fieldGroup(value: unknown) {
  return cleanGroupName(value) || "Enquiry details";
}

function initialsOf(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

async function assertKnownSource(name: string) {
  const trimmed = name.trim().replace(/\s+/g, " ");
  const row = await prisma.leadSourceOption.findFirst({
    where: { name: { equals: trimmed, mode: "insensitive" } },
  });
  if (!row) throw new Error("Choose a source");
  return row.name;
}

async function assertLead(user: User, leadId: string) {
  const lead = await prisma.lead.findFirst({ where: { id: leadId, deletedAt: null }, include: { stage: true } });
  if (!lead) throw new Error("Lead not found");
  if (!canViewAllLeads(user) && lead.assignedToId !== user.id) throw new Error("Not allowed");
  return lead;
}

export async function runAction(user: User, type: string, payload: Record<string, unknown>) {
  switch (type) {
    case "lead.create": {
      const created = await createManualLead({
        name: String(payload.name ?? ""),
        mobile: String(payload.mobile ?? ""),
        email: String(payload.email ?? ""),
        state: String(payload.state ?? ""),
        city: String(payload.city ?? ""),
        source: await assertKnownSource(String(payload.source ?? "Manual")),
        stageId: String(payload.stageId ?? "st_new"),
        assignedTo: String(payload.assignedTo ?? user.id),
        createdBy: user.id,
        message: String(payload.message ?? ""),
        original: { raw: (payload.original as { raw: Record<string, string> })?.raw ?? {} },
        customValues: (payload.customValues as Record<string, string | number | boolean | null>) ?? {},
      });
      try {
        await sendWelcomeEmail(created.lead.id);
      } catch {
        /* lead saved; welcome can be retried later */
      }
      return { leadId: created.lead.id, duplicate: created.duplicate };
    }
    case "lead.duplicateCheck": {
      const match = await lookupManualDuplicate(String(payload.mobile ?? ""), String(payload.email ?? ""));
      return { match };
    }
    case "lead.update": {
      const id = String(payload.id);
      const patch = (payload.patch ?? {}) as Partial<Lead>;
      const lead = await assertLead(user, id);
      const source = patch.source ? await assertKnownSource(String(patch.source)) : undefined;
      if (patch.assignedTo && patch.assignedTo !== lead.assignedToId) {
        if (!isAdmin(user) && !can(user, "reassign_leads")) throw new Error("Cannot reassign");
      }
      const repliedPatch =
        patch.emailRepliedAt === null
          ? { emailRepliedAt: null }
          : typeof patch.emailRepliedAt === "string"
            ? { emailRepliedAt: new Date(patch.emailRepliedAt) }
            : {};
      await prisma.$transaction(async (tx) => {
        await tx.lead.update({
          where: { id },
          data: {
            name: patch.name ?? undefined,
            mobile: patch.mobile ?? undefined,
            email: patch.email ?? undefined,
            state: patch.state ?? undefined,
            city: patch.city ?? undefined,
            message: patch.message ?? undefined,
            stageId: patch.stageId ?? undefined,
            assignedToId: patch.assignedTo ?? undefined,
            followupsDisabled: patch.followupsDisabled ?? undefined,
            unsubscribed: patch.unsubscribed ?? undefined,
            ...repliedPatch,
            source,
          },
        });
        if (patch.customValues) await saveCustomValues(id, patch.customValues, tx);
        if (patch.stageId && patch.stageId !== lead.stageId) {
          await tx.stageHistory.create({
            data: {
              leadId: id,
              fromStageId: lead.stageId,
              toStageId: patch.stageId,
              userId: user.id,
              note: String(payload.stageNote ?? "").trim(),
            },
          });
          await tx.notification.create({
            data: {
              userId: lead.assignedToId,
              type: "stage_changed",
              leadId: id,
              message: `Stage changed for ${lead.name}`,
            },
          });
        }
        if (patch.assignedTo && patch.assignedTo !== lead.assignedToId) {
          await tx.assignmentHistory.create({
            data: {
              leadId: id,
              fromUserId: lead.assignedToId,
              toUserId: patch.assignedTo,
              reason: "manual",
              byUserId: user.id,
            },
          });
        }
      });

      const nextStageId = patch.stageId ?? lead.stageId;
      const nextStage = await prisma.leadStage.findUnique({ where: { id: nextStageId } });
      const stopFollowups =
        patch.followupsDisabled === true ||
        patch.unsubscribed === true ||
        typeof patch.emailRepliedAt === "string" ||
        nextStage?.kind === "converted" ||
        nextStage?.kind === "lost";
      if (stopFollowups) {
        const reason = patch.emailRepliedAt
          ? "Lead replied"
          : patch.followupsDisabled
            ? "Follow-ups disabled"
            : patch.unsubscribed
              ? "Unsubscribed"
              : nextStage?.kind === "converted"
                ? "Lead converted"
                : nextStage?.kind === "lost"
                  ? "Lead lost"
                  : "cancelled";
        await cancelScheduledFollowups(id, reason);
      } else if (patch.stageId && patch.stageId !== lead.stageId) {
        try {
          await onLeadStageChanged(id, patch.stageId);
        } catch {
          /* stage saved; schedule can retry on next bootstrap */
        }
      }
      return { ok: true };
    }
    case "note.create": {
      const leadId = String(payload.leadId);
      await assertLead(user, leadId);
      await prisma.note.create({ data: { leadId, body: String(payload.body ?? ""), authorId: user.id } });
      return { ok: true };
    }
    case "activity.create": {
      const leadId = String(payload.leadId);
      await assertLead(user, leadId);
      const status = (payload.status as ActivityStatus) ?? "pending";
      await prisma.activity.create({
        data: {
          leadId,
          type: payload.type === "follow-up" ? "follow_up" : (payload.type as Exclude<ActivityType, "follow-up">),
          description: String(payload.description ?? ""),
          dueAt: new Date(String(payload.dueAt)),
          assignedToId: String(payload.assignedTo ?? user.id),
          status,
          completedAt: status === "completed" ? new Date() : null,
        },
      });
      return { ok: true };
    }
    case "todo.create": {
      const title = String(payload.title ?? "").trim();
      if (!title) throw new Error("Add a task title");
      await prisma.todo.create({
        data: {
          title,
          notes: String(payload.notes ?? "").trim(),
          ownerId: user.id,
          dueAt: parseOptionalDate(payload.dueAt),
          remindAt: parseOptionalDate(payload.remindAt),
        },
      });
      return { ok: true };
    }
    case "todo.update": {
      const id = String(payload.id ?? "");
      const task = await prisma.todo.findUnique({ where: { id } });
      if (!task) throw new Error("Task not found");
      if (task.ownerId !== user.id) throw new Error("Not allowed");
      const title = String(payload.title ?? "").trim();
      if (!title) throw new Error("Add a task title");
      const remindAt = parseOptionalDate(payload.remindAt);
      const remindChanged = (task.remindAt?.getTime() ?? null) !== (remindAt?.getTime() ?? null);
      await prisma.todo.update({
        where: { id },
        data: {
          title,
          notes: String(payload.notes ?? "").trim(),
          dueAt: parseOptionalDate(payload.dueAt),
          remindAt,
          remindedAt: remindChanged ? null : task.remindedAt,
        },
      });
      return { ok: true };
    }
    case "todo.complete": {
      const id = String(payload.id ?? "");
      const task = await prisma.todo.findUnique({ where: { id } });
      if (!task) throw new Error("Task not found");
      if (task.ownerId !== user.id) throw new Error("Not allowed");
      const status: TodoStatus = payload.status === "open" ? "open" : "done";
      await prisma.todo.update({
        where: { id },
        data: {
          status,
          completedAt: status === "done" ? new Date() : null,
        },
      });
      return { ok: true };
    }
    case "todo.delete": {
      const id = String(payload.id ?? "");
      const task = await prisma.todo.findUnique({ where: { id } });
      if (!task) throw new Error("Task not found");
      if (task.ownerId !== user.id) throw new Error("Not allowed");
      await prisma.todo.delete({ where: { id } });
      return { ok: true };
    }
    case "activity.complete": {
      const id = String(payload.id);
      const activity = await prisma.activity.findUnique({ where: { id } });
      if (!activity) throw new Error("Activity not found");
      await assertLead(user, activity.leadId);
      if (activity.status === "completed") return { ok: true };
      await prisma.activity.update({
        where: { id },
        data: {
          status: "completed",
          completedAt: new Date(),
          feedback: String(payload.note ?? "").trim(),
        },
      });
      return { ok: true };
    }
    case "quotation.create": {
      if (!isAdmin(user) && !can(user, "send_quotations")) throw new Error("Cannot send quotations");
      const leadId = String(payload.leadId);
      await assertLead(user, leadId);
      const items = (payload.items as QuotationItem[]) ?? [];
      const wantSend = (payload.status as QuotationStatus) === "sent";
      const rawOptions = payload.options as QuoteOptions | undefined;
      const options = rawOptions
        ? { ...rawOptions, ccEmails: normalizeEmails(rawOptions.ccEmails) }
        : undefined;
      const quote = await prisma.quotation.create({
        data: {
          leadId,
          createdById: user.id,
          recipient: String(payload.recipient ?? ""),
          totalAmount: Number(payload.totalAmount ?? 0),
          status: "draft",
          pdfPath: options ? encodeQuoteOptions(options) : null,
          items: {
            create: items.map((item) => ({
              spaceId: item.spaceId,
              name: item.name,
              details: item.details,
              planName: item.planName,
              duration: item.duration,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              lineTotal: item.lineTotal,
              city: item.city,
              location: item.location,
              listingUrl: item.listingUrl,
              state: item.state,
              kind: item.kind,
            })),
          },
        },
      });
      if (!wantSend) {
        await prisma.notification.create({
          data: {
            userId: user.id,
            type: "quotation_sent",
            leadId,
            message: "Quotation draft saved",
          },
        });
        return { quotationId: quote.id, sent: false };
      }
      try {
        await sendQuotationMail(quote.id);
        return { quotationId: quote.id, sent: true };
      } catch (err) {
        return {
          quotationId: quote.id,
          sent: false,
          mailError: err instanceof Error ? err.message : "SMTP send failed",
        };
      }
    }
    case "quotation.totals": {
      if (!isAdmin(user) && !can(user, "send_quotations")) throw new Error("Cannot send quotations");
      const quote = await prisma.quotation.findUnique({ where: { id: String(payload.id) } });
      if (!quote) throw new Error("Quotation not found");
      await assertLead(user, quote.leadId);
      const options = parseQuoteOptions(quote.pdfPath);
      await prisma.quotation.update({
        where: { id: quote.id },
        data: { pdfPath: encodeQuoteOptions({ ...options, showTotals: payload.showTotals !== false }) },
      });
      return { ok: true };
    }
    case "quotation.send": {
      if (!isAdmin(user) && !can(user, "send_quotations")) throw new Error("Cannot send quotations");
      const quote = await prisma.quotation.findUnique({ where: { id: String(payload.id) } });
      if (!quote) throw new Error("Quotation not found");
      await assertLead(user, quote.leadId);
      if (Array.isArray(payload.ccEmails) || typeof payload.showTotals === "boolean") {
        const options = parseQuoteOptions(quote.pdfPath);
        await prisma.quotation.update({
          where: { id: quote.id },
          data: {
            pdfPath: encodeQuoteOptions({
              ...options,
              ...(Array.isArray(payload.ccEmails)
                ? { ccEmails: normalizeEmails(payload.ccEmails.map((value) => String(value))) }
                : {}),
              ...(typeof payload.showTotals === "boolean" ? { showTotals: payload.showTotals } : {}),
            }),
          },
        });
      }
      try {
        await sendQuotationMail(quote.id);
        return { quotationId: quote.id, sent: true };
      } catch (err) {
        return {
          quotationId: quote.id,
          sent: false,
          mailError: err instanceof Error ? err.message : "SMTP send failed",
        };
      }
    }
    case "smtp.test": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const to = user.email.trim();
      if (!to) throw new Error("Your account has no email address");
      await sendMail({
        to,
        subject: "VS CRM test email",
        text: "SMTP is working. Quotations can now be emailed from VS CRM.",
        html: "<p>SMTP is working. Quotations can now be emailed from VS CRM.</p>",
      });
      return { to };
    }
    case "field.upsert": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const field = payload as Partial<CustomField> & { label: string; type: FieldType };
      const group = fieldGroup(field.group);
      if (field.id) {
        const current = await prisma.customField.findUnique({ where: { id: field.id } });
        let position = current?.position;
        if (current && current.group !== group) {
          const last = await prisma.customField.findFirst({ where: { group }, orderBy: { position: "desc" } });
          position = (last?.position ?? -1) + 1;
        }
        await prisma.customField.update({
          where: { id: field.id },
          data: {
            label: field.label,
            type: field.type,
            options: field.options ?? [],
            required: field.required,
            isActive: field.isActive,
            group,
            position,
            defaultValue: field.defaultValue,
          },
        });
      } else {
        const last = await prisma.customField.findFirst({ where: { group }, orderBy: { position: "desc" } });
        await prisma.customField.create({
          data: {
            key: slugify(field.label),
            label: field.label,
            type: field.type,
            options: field.options ?? [],
            required: field.required ?? false,
            group,
            defaultValue: field.defaultValue ?? "",
            position: (last?.position ?? -1) + 1,
            createdById: user.id,
          },
        });
      }
      return { ok: true };
    }
    case "fieldGroup.setActive": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const name = String(payload.name ?? "").trim();
      if (!name) throw new Error("Group name is required");
      const active = Boolean(payload.isActive);
      const current = await prisma.setting.findUnique({ where: { key: "fieldGroups" } });
      const inactive = inactiveFieldGroupsFrom(current?.value).filter((group) => group !== name);
      if (!active) inactive.push(name);
      await prisma.setting.upsert({
        where: { key: "fieldGroups" },
        update: { value: { inactive } },
        create: { key: "fieldGroups", value: { inactive } },
      });
      return { ok: true };
    }
    case "fieldGroup.rename": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const from = cleanGroupName(payload.from);
      const typed = cleanGroupName(payload.to);
      if (!from || !typed) throw new Error("Group name is required");
      const moving = await prisma.customField.findMany({ where: { group: from }, orderBy: { position: "asc" } });
      if (moving.length === 0) throw new Error("Group not found");
      const match = await prisma.customField.findFirst({
        where: { group: { equals: typed, mode: "insensitive" } },
      });
      const to = match?.group ?? typed;
      if (to === from) return { ok: true };
      const merging = Boolean(match && match.group !== from);
      const last = merging
        ? await prisma.customField.findFirst({ where: { group: to }, orderBy: { position: "desc" } })
        : null;
      const start = (last?.position ?? -1) + 1;
      await prisma.$transaction(async (tx) => {
        for (const [index, field] of moving.entries()) {
          await tx.customField.update({
            where: { id: field.id },
            data: { group: to, position: merging ? start + index : field.position },
          });
        }
        const current = await tx.setting.findUnique({ where: { key: "fieldGroups" } });
        const previous = inactiveFieldGroupsFrom(current?.value);
        if (!previous.includes(from)) return;
        const inactive = previous.filter((group) => group !== from);
        if (!merging) inactive.push(to);
        await tx.setting.update({ where: { key: "fieldGroups" }, data: { value: { inactive } } });
      });
      return { ok: true };
    }
    case "field.reorder": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const ids = Array.isArray(payload.ids) ? payload.ids.map(String).filter(Boolean) : [];
      if (ids.length === 0) return { ok: true };
      await prisma.$transaction(
        ids.map((id, position) => prisma.customField.update({ where: { id }, data: { position } })),
      );
      return { ok: true };
    }
    case "stage.upsert": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const stage = payload as Partial<Stage> & { name: string };
      if (stage.id) {
        await prisma.leadStage.update({
          where: { id: stage.id },
          data: {
            name: stage.name,
            kind: stage.kind as StageKind | undefined,
            color: stage.color,
            isActive: stage.isActive,
          },
        });
      } else {
        const name = stage.name.trim();
        if (!name) throw new Error("Stage name is required");
        const existing = await prisma.leadStage.findMany({ select: { id: true, name: true } });
        if (
          existing.some(
            (row) => row.name.trim().toLowerCase().replace(/[\s_/.-]+/g, "") ===
              name.toLowerCase().replace(/[\s_/.-]+/g, ""),
          )
        ) {
          throw new Error("A stage with this name already exists");
        }
        const count = existing.length;
        await prisma.leadStage.create({
          data: {
            id: `st_${slugify(name)}_${Date.now().toString(36)}`,
            name,
            position: count + 1,
            kind: (stage.kind as StageKind) ?? "open",
            color: stage.color ?? "#64748B",
          },
        });
      }
      return { ok: true };
    }
    case "stage.reorder": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const id = String(payload.id);
      const dir = Number(payload.dir) as -1 | 1;
      const ordered = await prisma.leadStage.findMany({ orderBy: { position: "asc" } });
      const idx = ordered.findIndex((s) => s.id === id);
      const swap = idx + dir;
      if (idx < 0 || swap < 0 || swap >= ordered.length) return { ok: true };
      const a = ordered[idx];
      const b = ordered[swap];
      await prisma.$transaction([
        prisma.leadStage.update({ where: { id: a.id }, data: { position: b.position } }),
        prisma.leadStage.update({ where: { id: b.id }, data: { position: a.position } }),
      ]);
      return { ok: true };
    }
    case "user.upsert": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const input = payload as Partial<User> & { name: string; email: string; password?: string };
      const name = String(input.name ?? "").trim();
      const email = String(input.email ?? "").trim().toLowerCase();
      const phone = String(input.phone ?? "").trim();
      if (!name) throw new Error("Name is required");
      if (!email) throw new Error("Email is required");
      if (input.id) {
        const existing = await prisma.user.findUnique({ where: { id: input.id } });
        if (!existing) throw new Error("User not found");
        const emailTaken = await prisma.user.findFirst({
          where: { email, NOT: { id: input.id } },
          select: { id: true },
        });
        if (emailTaken) throw new Error("Another user already has this email");
        const deactivating = existing.isActive && input.isActive === false;
        await prisma.$transaction(async (tx) => {
          await tx.user.update({
            where: { id: input.id },
            data: {
              name,
              email,
              phone,
              initials: initialsOf(name),
              isActive: input.isActive,
              inRotation: input.inRotation,
              ...(input.password ? { passwordHash: hashSync(input.password, 12) } : {}),
            },
          });
          if (input.permissions) {
            await tx.userPermission.update({
              where: { userId: input.id! },
              data: {
                viewAllLeads: input.permissions.view_all_leads,
                reassignLeads: input.permissions.reassign_leads,
                export: existing.role === "admin",
                createFields: input.permissions.create_fields,
                sendQuotations: input.permissions.send_quotations,
              },
            });
          }
          if (deactivating) {
            const admin = await tx.user.findFirst({ where: { role: "admin", isActive: true } });
            if (admin) {
              const open = await tx.lead.findMany({
                where: { assignedToId: input.id, deletedAt: null, stage: { kind: "open" } },
              });
              for (const lead of open) {
                await tx.lead.update({ where: { id: lead.id }, data: { assignedToId: admin.id } });
                await tx.assignmentHistory.create({
                  data: {
                    leadId: lead.id,
                    fromUserId: input.id,
                    toUserId: admin.id,
                    reason: "deactivation",
                    byUserId: user.id,
                  },
                });
              }
            }
          }
        });
      } else {
        const emailTaken = await prisma.user.findFirst({
          where: { email },
          select: { id: true },
        });
        if (emailTaken) throw new Error("Another user already has this email");
        const password = input.password?.trim() || "ChangeMe123!";
        await prisma.user.create({
          data: {
            name,
            email,
            phone,
            initials: initialsOf(name),
            role: "salesperson",
            passwordHash: hashSync(password, 12),
            permissions: { create: {} },
          },
        });
      }
      return { ok: true };
    }
    case "assignment.shares": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const shares = (payload.shares as AssignmentShare[]).map((share) => ({
        source: share.source,
        userId: share.userId,
        percent: Number(share.percent),
      }));
      validateShares(shares);
      const dbShares = shares.map((share) => ({
        source: toDbSource(share.source),
        userId: share.userId,
        percent: share.percent,
      }));
      const inPool = [...new Set(dbShares.map((share) => share.userId))];
      await prisma.$transaction(async (tx) => {
        await tx.assignmentShare.deleteMany();
        if (dbShares.length) await tx.assignmentShare.createMany({ data: dbShares });
        await tx.user.updateMany({ where: { role: "salesperson" }, data: { inRotation: false } });
        if (inPool.length) {
          await tx.user.updateMany({ where: { id: { in: inPool } }, data: { inRotation: true } });
        }
        await resetAssignmentCounts(tx);
      });
      return { ok: true };
    }
    case "template.upsert": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const t = payload as EmailTemplate;
      await prisma.emailTemplate.upsert({
        where: { id: t.id },
        update: { subject: t.subject, body: t.body, delayDays: t.delayDays, isActive: t.isActive },
        create: {
          id: t.id,
          kind: t.kind,
          stageId: t.stageId,
          subject: t.subject,
          body: t.body,
          delayDays: t.delayDays,
          isActive: t.isActive,
        },
      });
      return { ok: true };
    }
    case "followups.config": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const config = await saveFollowupConfig(payload as StageFollowupConfig);
      return { config };
    }
    case "followups.testSend": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const templateId = String(payload.templateId ?? "").trim();
      if (!templateId) throw new Error("Choose a template to test");
      const toEmail = String(payload.toEmail ?? user.email).trim() || user.email;
      const result = await sendTestFollowupEmail({
        templateId,
        toEmail,
        salespersonName: user.name,
        salespersonPhone: user.phone,
      });
      return result;
    }
    case "followups.sendWelcome": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const leadId = String(payload.leadId ?? "").trim();
      if (!leadId) throw new Error("Lead id required");
      const result = await sendWelcomeEmail(leadId);
      if (!result.sent) {
        throw new Error(result.error || "Welcome was not sent (already sent, disabled, or missing email)");
      }
      return result;
    }
    case "quotationCopy.update": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const copy = normalizeQuotationCopy(payload);
      await prisma.setting.upsert({
        where: { key: "quotation" },
        update: { value: copy },
        create: { key: "quotation", value: copy },
      });
      return { ok: true };
    }
    case "settings.update": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const patch = payload as Partial<AppSettings>;
      const current = await prisma.setting.findUnique({ where: { key: "app" } });
      const prev = (current?.value ?? {}) as AppSettings & {
        smtp?: { password?: string };
        meta?: Partial<AppSettings["meta"]>;
      };
      const keepPassword = !patch.smtp || isMaskedSecret(patch.smtp.password);
      const keepAppSecret = !patch.meta || isMaskedSecret(patch.meta.appSecret);
      const keepPageToken = !patch.meta || isMaskedSecret(patch.meta.pageAccessToken);
      const next = {
        ...prev,
        ...patch,
        smtp: {
          ...(typeof prev.smtp === "object" ? prev.smtp : {}),
          ...(patch.smtp ?? {}),
          password: keepPassword
            ? prev.smtp?.password ?? ""
            : encryptSecret(patch.smtp?.password ?? ""),
        },
        meta: {
          ...(typeof prev.meta === "object" ? prev.meta : {}),
          ...(patch.meta ?? {}),
          appSecret: keepAppSecret
            ? prev.meta?.appSecret ?? ""
            : encryptSecret(patch.meta?.appSecret ?? ""),
          pageAccessToken: keepPageToken
            ? prev.meta?.pageAccessToken ?? ""
            : encryptSecret(patch.meta?.pageAccessToken ?? ""),
        },
      };
      await prisma.setting.upsert({
        where: { key: "app" },
        update: { value: next },
        create: { key: "app", value: next },
      });
      return { ok: true };
    }
    case "notifications.read": {
      const ids = payload.ids as string[] | undefined;
      await prisma.notification.updateMany({
        where: { userId: user.id, ...(ids ? { id: { in: ids } } : { readAt: null }) },
        data: { readAt: new Date() },
      });
      return { ok: true };
    }
    case "event.reprocess": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const event = await prisma.incomingEvent.findUnique({ where: { id: String(payload.id) } });
      if (!event) throw new Error("Event not found");
      if (event.source === "MetaAds") await processMetaEvent(event.id);
      else await processWebsiteEvent(event.id);
      return { ok: true };
    }
    case "meta.checkToken": {
      if (!isAdmin(user)) throw new Error("Admin only");
      return inspectStoredPageToken();
    }
    case "source.create": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const name = String(payload.name ?? "").trim().replace(/\s+/g, " ");
      if (name.length < 2 || name.length > 40) throw new Error("Use 2 to 40 characters");
      const existing = await prisma.leadSourceOption.findMany();
      if (existing.some((row) => row.name.toLowerCase() === name.toLowerCase()) || isBuiltinSource(name)) {
        throw new Error("That source already exists");
      }
      const position = existing.reduce((max, row) => Math.max(max, row.position), -1) + 1;
      await prisma.leadSourceOption.create({ data: { name, builtIn: false, position } });
      return { ok: true };
    }
    case "source.delete": {
      if (!isAdmin(user)) throw new Error("Admin only");
      const row = await prisma.leadSourceOption.findUnique({ where: { id: String(payload.id) } });
      if (!row) throw new Error("Source not found");
      if (row.builtIn) throw new Error("Website, Meta Ads, Google Ads and Manual cannot be deleted");
      const used = await prisma.lead.count({ where: { source: row.name, deletedAt: null } });
      if (used > 0) throw new Error("This source is still used by leads");
      await prisma.leadSourceOption.delete({ where: { id: row.id } });
      return { ok: true };
    }
    case "password.update": {
      const password = String(payload.password ?? "");
      if (password.length < 8) throw new Error("Password must be at least 8 characters");
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: hashSync(password, 12) },
      });
      return { ok: true };
    }
    default:
      throw new Error(`Unknown action ${type}`);
  }
}
