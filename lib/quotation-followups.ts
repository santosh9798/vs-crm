import { prisma } from "@/lib/db";
import { renderCrmTemplateEmail } from "@/lib/crm-email";
import { sendMail } from "@/lib/mail";
import {
  FOLLOWUP_SETTING_KEY,
  FOLLOWUP_TEMPLATE_PREFIX,
  LEGACY_FOLLOWUP_TEMPLATE_PREFIX,
  WELCOME_TEMPLATE_ID,
  defaultFollowupConfig,
  isFollowupTemplateId,
  normalizeFollowupConfig,
  ruleForStage,
  threadSubject,
  type StageFollowupConfig,
  type StageFollowupRule,
} from "@/lib/quotation-followups-shared";

export {
  FOLLOWUP_SETTING_KEY,
  FOLLOWUP_TEMPLATE_PREFIX,
  WELCOME_TEMPLATE_ID,
  defaultFollowupConfig,
  isFollowupTemplateId,
  normalizeFollowupConfig,
  threadSubject,
  type StageFollowupConfig,
  type StageFollowupRule,
  type FollowupPhase,
  type QuotationFollowupConfig,
} from "@/lib/quotation-followups-shared";

const DEFAULT_BODIES: Record<string, { subject: string; body: string }> = {
  [WELCOME_TEMPLATE_ID]: {
    subject: "Welcome to {{company_name}}, {{lead_name}}",
    body: "Hi {{lead_name}},\n\nThank you for your interest in a virtual office with {{company_name}}. We're glad to support your next step.\n\nYour advisor will be in touch shortly to understand your requirements and recommend suitable locations.\n\nReply to this email anytime if you have questions in the meantime.",
  },
  et_sf_active: {
    subject: "Following up on your quotation",
    body: "Hi {{lead_name}},\n\nI wanted to follow up on the virtual office quotation we shared with you.\n\nIf helpful, I can walk you through the locations, compare plans, or adjust the quotation to better match your needs.\n\nJust reply to this email and I'll take care of it.",
  },
  et_sf_active_rnr: {
    subject: "Still interested? We tried reaching you",
    body: "Hi {{lead_name}},\n\nWe tried reaching you about your virtual office enquiry and wanted to make sure you still have what you need.\n\nIf now is a better time, reply to this email or call us and we'll pick up right where we left off.",
  },
  et_sf_interested: {
    subject: "Next steps for your virtual office",
    body: "Hi {{lead_name}},\n\nGreat to hear you're interested in moving ahead with {{company_name}}.\n\nTell us if you'd like a revised quotation, a shortlist of addresses, or a quick call to finalise next steps — we're ready when you are.",
  },
  et_sf_booking: {
    subject: "Ready when you are to book",
    body: "Hi {{lead_name}},\n\nYour booking with {{company_name}} is nearly complete.\n\nIf you need any help with payment, paperwork, or choosing the final address, reply to this email and we'll assist you promptly.",
  },
};

const LEGACY_BODIES = new Set([
  "Hi {{lead_name}},\n\nThank you for your interest in a virtual office with {{company_name}}. {{salesperson_name}} ({{salesperson_phone}}) will be in touch shortly.\n\n— {{company_name}}",
  "Hi {{lead_name}},\n\nJust checking in on the virtual office quotation we shared. Happy to walk you through the locations or adjust anything.\n\n{{salesperson_name}}\n{{salesperson_phone}}",
  "Hi {{lead_name}},\n\nJust checking in on the virtual office quotation we shared.\n\n{{salesperson_name}}\n{{salesperson_phone}}",
  "Hi {{lead_name}},\n\nWe tried reaching you about your virtual office enquiry. Reply to this email or call {{salesperson_phone}} when you have a moment.\n\n{{salesperson_name}}",
  "Hi {{lead_name}},\n\nWe tried reaching you about your virtual office enquiry. Reply or call {{salesperson_phone}}.\n\n{{salesperson_name}}",
  "Hi {{lead_name}},\n\nGreat to hear you are interested. Tell us if you want a revised quotation or a quick call to shortlist addresses.\n\n{{salesperson_name}}\n{{salesperson_phone}}",
  "Hi {{lead_name}},\n\nGreat to hear you are interested. Reply if you want a revised quotation.\n\n{{salesperson_name}}\n{{salesperson_phone}}",
  "Hi {{lead_name}},\n\nYour booking is almost there. Reply if you need help completing payment or paperwork.\n\n{{salesperson_name}}\n{{salesperson_phone}}",
  "Hi {{lead_name}},\n\nYour booking is almost there. Reply if you need help completing it.\n\n{{salesperson_name}}\n{{salesperson_phone}}",
]);

function fill(template: string, vars: Record<string, string>) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? "");
}

function atHour(daysFromNow: number, hour = 10) {
  const at = new Date();
  at.setHours(hour, 0, 0, 0);
  at.setDate(at.getDate() + daysFromNow);
  return at;
}

export async function ensureFollowupTemplates(config: StageFollowupConfig) {
  const ids = [
    config.welcomeTemplateId || WELCOME_TEMPLATE_ID,
    ...config.stages.map((row) => row.templateId),
  ];
  for (const id of ids) {
    const defaults = DEFAULT_BODIES[id] ?? {
      subject: "Follow-up from {{company_name}}",
      body: "Hi {{lead_name}},\n\nFollowing up from {{company_name}}.\n\n{{salesperson_name}}\n{{salesperson_phone}}",
    };
    const existing = await prisma.emailTemplate.findUnique({ where: { id } });
    if (!existing) {
      await prisma.emailTemplate.create({
        data: {
          id,
          kind: "quotation",
          subject: defaults.subject,
          body: defaults.body,
          delayDays: 1,
          isActive: true,
        },
      });
      continue;
    }
    if (LEGACY_BODIES.has(existing.body)) {
      await prisma.emailTemplate.update({
        where: { id },
        data: { subject: defaults.subject, body: defaults.body, isActive: true },
      });
    }
  }
}

export async function loadFollowupConfig(): Promise<StageFollowupConfig> {
  const setting = await prisma.setting.findUnique({ where: { key: FOLLOWUP_SETTING_KEY } });
  const legacy = setting
    ? null
    : await prisma.setting.findUnique({ where: { key: "quotationFollowups" } });
  const config = normalizeFollowupConfig(setting?.value ?? legacy?.value);
  await ensureFollowupTemplates(config);
  return config;
}

export async function saveFollowupConfig(input: StageFollowupConfig) {
  const config = normalizeFollowupConfig(input);
  await ensureFollowupTemplates(config);
  await prisma.setting.upsert({
    where: { key: FOLLOWUP_SETTING_KEY },
    update: { value: config },
    create: { key: FOLLOWUP_SETTING_KEY, value: config },
  });
  if (!config.enabled) {
    await prisma.emailJob.updateMany({
      where: {
        status: "scheduled",
        OR: [
          { templateId: { startsWith: FOLLOWUP_TEMPLATE_PREFIX } },
          { templateId: { startsWith: LEGACY_FOLLOWUP_TEMPLATE_PREFIX } },
        ],
      },
      data: { status: "cancelled", response: "Follow-ups disabled globally" },
    });
  }
  return config;
}

export async function cancelScheduledFollowups(leadId: string, reason = "cancelled") {
  await prisma.emailJob.updateMany({
    where: {
      leadId,
      status: "scheduled",
      OR: [
        { templateId: { startsWith: FOLLOWUP_TEMPLATE_PREFIX } },
        { templateId: { startsWith: LEGACY_FOLLOWUP_TEMPLATE_PREFIX } },
      ],
    },
    data: {
      status: "cancelled",
      response: reason,
    },
  });
}

async function companyName() {
  const setting = await prisma.setting.findUnique({ where: { key: "app" } });
  if (setting?.value && typeof setting.value === "object" && "companyName" in setting.value) {
    return String((setting.value as { companyName?: string }).companyName ?? "VOspaces");
  }
  return "VOspaces";
}

async function resolveThread(leadId: string) {
  const quoteJob = await prisma.emailJob.findFirst({
    where: {
      leadId,
      templateId: "et_quote",
      status: "sent",
      response: { not: "" },
    },
    orderBy: { sentAt: "desc" },
  });
  if (quoteJob?.response && quoteJob.response !== "sent") {
    return {
      inReplyTo: quoteJob.response,
      subject: threadSubject(quoteJob.messageSubject || "Your virtual office quotation"),
      quotationId: quoteJob.quotationId,
    };
  }
  const welcomeJob = await prisma.emailJob.findFirst({
    where: {
      leadId,
      templateId: { in: [WELCOME_TEMPLATE_ID, "et_new", "et_sf_welcome"] },
      status: "sent",
      response: { not: "" },
    },
    orderBy: { sentAt: "desc" },
  });
  if (welcomeJob?.response && welcomeJob.response !== "sent") {
    return {
      inReplyTo: welcomeJob.response,
      subject: threadSubject(welcomeJob.messageSubject || welcomeJob.templateId),
      quotationId: null as string | null,
    };
  }
  return { inReplyTo: "", subject: "", quotationId: null as string | null };
}

async function shouldStopFollowups(leadId: string) {
  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    include: { stage: true },
  });
  if (!lead) return "Lead missing";
  if (lead.followupsDisabled) return "Follow-ups disabled";
  if (lead.unsubscribed) return "Unsubscribed";
  if (lead.emailRepliedAt) return "Lead replied";
  if (lead.stage.kind === "converted") return "Lead converted";
  if (lead.stage.kind === "lost") return "Lead lost";
  if (lead.stageId === "st_irrelevant") return "Lead irrelevant";
  return null;
}

export async function sendWelcomeEmail(leadId: string) {
  const config = await loadFollowupConfig();
  if (!config.enabled || !config.welcomeEnabled) return { sent: false };

  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    include: { assignedTo: true, stage: true },
  });
  if (!lead) return { sent: false };
  const to = lead.email.trim();
  if (!to) return { sent: false };
  if (lead.followupsDisabled || lead.unsubscribed || lead.emailRepliedAt) return { sent: false };

  // Skip only if this inbox already got a welcome (duplicates with a new email still get one).
  const alreadyWelcomed = await prisma.emailJob.findFirst({
    where: {
      status: { in: ["sent", "scheduled"] },
      templateId: { in: [config.welcomeTemplateId, WELCOME_TEMPLATE_ID, "et_new"] },
      OR: [{ leadId }, { toEmail: { equals: to, mode: "insensitive" } }],
    },
  });
  if (alreadyWelcomed) return { sent: false };

  const template = await prisma.emailTemplate.findUnique({ where: { id: config.welcomeTemplateId } });
  if (!template?.isActive) return { sent: false };

  const vars = {
    lead_name: lead.name,
    salesperson_name: lead.assignedTo.name,
    salesperson_phone: lead.assignedTo.phone,
    company_name: await companyName(),
    stage: lead.stage.name,
  };
  const rendered = renderCrmTemplateEmail({
    templateId: template.id,
    subject: template.subject,
    body: template.body,
    vars,
  });
  const job = await prisma.emailJob.create({
    data: {
      leadId,
      templateId: template.id,
      toEmail: to,
      scheduledAt: new Date(),
      status: "scheduled",
      messageSubject: rendered.subject,
    },
  });
  try {
    const info = await sendMail({
      to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      replyTo: lead.assignedTo.email || undefined,
    });
    await prisma.emailJob.update({
      where: { id: job.id },
      data: {
        status: "sent",
        sentAt: new Date(),
        attempts: 1,
        response: info.messageId,
        messageSubject: rendered.subject,
      },
    });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Welcome email failed";
    await prisma.emailJob.update({
      where: { id: job.id },
      data: { status: "failed", attempts: 1, response: message },
    });
    return { sent: false, error: message };
  }
}

function buildScheduleDates(rule: StageFollowupRule) {
  const dates: Date[] = [];
  if (rule.untilChange) {
    dates.push(atHour(Math.max(0, rule.firstDelayDays)));
    return dates;
  }
  const count = Math.max(1, rule.count);
  let day = Math.max(0, rule.firstDelayDays);
  for (let i = 0; i < count; i += 1) {
    dates.push(atHour(day));
    day += Math.max(1, rule.intervalDays);
  }
  return dates;
}

export async function scheduleStageFollowups(leadId: string, stageId: string) {
  const config = await loadFollowupConfig();
  await cancelScheduledFollowups(leadId, "stage changed");

  if (!config.enabled) return { scheduled: 0 };
  if (["st_converted", "st_lost", "st_irrelevant", "st_new"].includes(stageId)) {
    return { scheduled: 0 };
  }

  const rule = ruleForStage(config, stageId);
  if (!rule || !rule.enabled) return { scheduled: 0 };

  const stop = await shouldStopFollowups(leadId);
  if (stop) return { scheduled: 0 };

  const lead = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!lead) return { scheduled: 0 };
  const to = lead.email.trim();
  if (!to) return { scheduled: 0 };

  const thread = await resolveThread(leadId);
  const template = await prisma.emailTemplate.findUnique({ where: { id: rule.templateId } });
  const subject =
    thread.subject ||
    threadSubject(template?.subject ? fill(template.subject, { lead_name: lead.name, company_name: "VOspaces", salesperson_name: "", salesperson_phone: "", stage: "" }) : "Follow-up");

  const dates = buildScheduleDates(rule);
  if (!dates.length) return { scheduled: 0 };

  await prisma.emailJob.createMany({
    data: dates.map((scheduledAt) => ({
      leadId,
      templateId: rule.templateId,
      quotationId: thread.quotationId,
      toEmail: to,
      scheduledAt,
      status: "scheduled" as const,
      inReplyTo: thread.inReplyTo,
      messageSubject: subject,
    })),
  });
  return { scheduled: dates.length };
}

export async function onLeadStageChanged(leadId: string, toStageId: string) {
  return scheduleStageFollowups(leadId, toStageId);
}

/** @deprecated quotation-phase scheduling removed; stage move drives follow-ups. */
export async function scheduleQuotationFollowups(_input: {
  quotationId: string;
  leadId: string;
  toEmail: string;
  rootMessageId: string;
  rootSubject: string;
}) {
  return { scheduled: 0 };
}

async function scheduleNextUntilChange(job: {
  leadId: string;
  templateId: string;
  toEmail: string;
  inReplyTo: string;
  messageSubject: string;
  quotationId: string | null;
}) {
  const config = await loadFollowupConfig();
  const lead = await prisma.lead.findUnique({ where: { id: job.leadId } });
  if (!lead) return;
  const rule = ruleForStage(config, lead.stageId);
  if (!rule || !rule.untilChange || !rule.enabled || rule.templateId !== job.templateId) return;
  const stop = await shouldStopFollowups(job.leadId);
  if (stop) return;

  await prisma.emailJob.create({
    data: {
      leadId: job.leadId,
      templateId: job.templateId,
      quotationId: job.quotationId,
      toEmail: job.toEmail,
      scheduledAt: atHour(Math.max(1, rule.intervalDays)),
      status: "scheduled",
      inReplyTo: job.inReplyTo,
      messageSubject: job.messageSubject,
    },
  });
}

export async function deliverDueQuotationFollowups() {
  const now = new Date();
  const due = await prisma.emailJob.findMany({
    where: {
      status: "scheduled",
      scheduledAt: { lte: now },
      OR: [
        { templateId: { startsWith: FOLLOWUP_TEMPLATE_PREFIX } },
        { templateId: { startsWith: LEGACY_FOLLOWUP_TEMPLATE_PREFIX } },
      ],
    },
    include: {
      template: true,
      lead: { include: { assignedTo: true, stage: true } },
    },
    orderBy: { scheduledAt: "asc" },
    take: 25,
  });
  if (!due.length) return;

  const company = await companyName();

  const config = await loadFollowupConfig();
  if (!config.enabled) {
    await prisma.emailJob.updateMany({
      where: {
        id: { in: due.map((job) => job.id) },
      },
      data: { status: "cancelled", response: "Follow-ups disabled globally" },
    });
    return;
  }

  for (const job of due) {
    const stop = await shouldStopFollowups(job.leadId);
    if (stop) {
      await prisma.emailJob.update({
        where: { id: job.id },
        data: { status: "cancelled", response: stop, attempts: { increment: 1 } },
      });
      await cancelScheduledFollowups(job.leadId, stop);
      continue;
    }

    const rule = ruleForStage(config, job.lead.stageId);
    if (!rule || rule.templateId !== job.templateId) {
      await prisma.emailJob.update({
        where: { id: job.id },
        data: {
          status: "cancelled",
          response: "Lead left this stage",
          attempts: { increment: 1 },
        },
      });
      continue;
    }

    if (!job.template.isActive) {
      await prisma.emailJob.update({
        where: { id: job.id },
        data: { status: "cancelled", response: "Template inactive", attempts: { increment: 1 } },
      });
      continue;
    }

    const vars = {
      lead_name: job.lead.name,
      salesperson_name: job.lead.assignedTo.name,
      salesperson_phone: job.lead.assignedTo.phone,
      company_name: company,
      stage: job.lead.stage.name,
    };
    const rendered = renderCrmTemplateEmail({
      templateId: job.templateId,
      subject: job.template.subject,
      body: job.template.body,
      vars,
    });
    const subject = job.messageSubject || threadSubject(rendered.subject);
    try {
      const info = await sendMail({
        to: job.toEmail,
        subject,
        text: rendered.text,
        html: rendered.html,
        replyTo: job.lead.assignedTo.email || undefined,
        inReplyTo: job.inReplyTo || undefined,
        references: job.inReplyTo || undefined,
      });
      await prisma.emailJob.update({
        where: { id: job.id },
        data: {
          status: "sent",
          sentAt: new Date(),
          attempts: { increment: 1 },
          response: info.messageId,
        },
      });
      await prisma.notification.create({
        data: {
          userId: job.lead.assignedToId,
          type: "email_sent",
          leadId: job.leadId,
          message: `Follow-up emailed to ${job.toEmail}`,
        },
      });
      await scheduleNextUntilChange({
        leadId: job.leadId,
        templateId: job.templateId,
        toEmail: job.toEmail,
        inReplyTo: job.inReplyTo || info.messageId,
        messageSubject: subject,
        quotationId: job.quotationId,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Follow-up send failed";
      await prisma.emailJob.update({
        where: { id: job.id },
        data: {
          status: "failed",
          attempts: { increment: 1 },
          response: message,
        },
      });
      await prisma.notification.create({
        data: {
          userId: job.lead.assignedToId,
          type: "email_failed",
          leadId: job.leadId,
          message: `Follow-up failed: ${message}`,
        },
      });
    }
  }
}

/** Sends the selected template to an address without touching lead schedules. */
export async function sendTestFollowupEmail(input: {
  templateId: string;
  toEmail: string;
  salespersonName: string;
  salespersonPhone: string;
}) {
  const to = input.toEmail.trim();
  if (!to) throw new Error("No email address to send the test to");
  await ensureFollowupTemplates(await loadFollowupConfig());
  const template = await prisma.emailTemplate.findUnique({ where: { id: input.templateId } });
  if (!template) throw new Error("Template not found");
  const company = await companyName();
  const rendered = renderCrmTemplateEmail({
    templateId: template.id,
    subject: template.subject,
    body: template.body,
    vars: {
      lead_name: "Test Lead",
      company_name: company,
      stage: "Active",
      salesperson_name: input.salespersonName || "Sales advisor",
      salesperson_phone: input.salespersonPhone || "",
    },
  });
  const info = await sendMail({
    to,
    subject: `[TEST] ${rendered.subject}`,
    text: rendered.text,
    html: rendered.html,
  });
  return { sent: true, to, messageId: info.messageId };
}
