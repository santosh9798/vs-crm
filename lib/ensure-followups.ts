import { prisma } from "@/lib/db";

let ready: Promise<void> | null = null;

export function ensureFollowupSchema() {
  ready ??= apply().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

async function apply() {
  const name = "20261130140000_quotation_followups";
  const checksum = "cfae5a8d9eb932cf5864ccd9c19be453a37de766048a6f424262509e129182c9";
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(22165000)`;
    await tx.$executeRawUnsafe(
      `ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "emailRepliedAt" TIMESTAMP(3)`,
    );
    await tx.$executeRawUnsafe(`ALTER TABLE "EmailJob" ADD COLUMN IF NOT EXISTS "quotationId" TEXT`);
    await tx.$executeRawUnsafe(
      `ALTER TABLE "EmailJob" ADD COLUMN IF NOT EXISTS "inReplyTo" TEXT NOT NULL DEFAULT ''`,
    );
    await tx.$executeRawUnsafe(
      `ALTER TABLE "EmailJob" ADD COLUMN IF NOT EXISTS "messageSubject" TEXT NOT NULL DEFAULT ''`,
    );
    await tx.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "EmailJob_status_scheduledAt_idx" ON "EmailJob"("status", "scheduledAt")`,
    );
    await tx.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "EmailJob_quotationId_idx" ON "EmailJob"("quotationId")`,
    );
    await tx.$executeRawUnsafe(`
      DO $$ BEGIN
        ALTER TABLE "EmailJob" ADD CONSTRAINT "EmailJob_quotationId_fkey"
        FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);
    await tx.$executeRaw`
      INSERT INTO "_prisma_migrations" (
        id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count
      )
      SELECT
        md5(random()::text || clock_timestamp()::text),
        ${checksum},
        NOW(),
        ${name},
        NULL,
        NULL,
        NOW(),
        1
      WHERE NOT EXISTS (
        SELECT 1 FROM "_prisma_migrations" WHERE migration_name = ${name}
      )
    `;
  });
  await ensurePipelineStages();
}

function normalizeStageName(name: string) {
  return name.trim().toLowerCase().replace(/[\s_/.-]+/g, "");
}

function isActiveRnrName(name: string) {
  const n = normalizeStageName(name);
  return n === "activernr" || n === "activeandrnr";
}

function isIrrelevantName(name: string) {
  return normalizeStageName(name) === "irrelevant";
}

async function mergeDuplicateStages(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  canonicalId: string,
  match: (name: string) => boolean,
) {
  const stages = (await tx.leadStage.findMany({
    select: { id: true, name: true },
  })) as { id: string; name: string }[];
  const duplicates = stages.filter((row: { id: string; name: string }) => row.id !== canonicalId && match(row.name));
  for (const dup of duplicates) {
    await tx.lead.updateMany({ where: { stageId: dup.id }, data: { stageId: canonicalId } });
    await tx.stageHistory.updateMany({ where: { fromStageId: dup.id }, data: { fromStageId: canonicalId } });
    await tx.stageHistory.updateMany({ where: { toStageId: dup.id }, data: { toStageId: canonicalId } });
    await tx.emailTemplate.updateMany({ where: { stageId: dup.id }, data: { stageId: canonicalId } });
    await tx.leadStage.delete({ where: { id: dup.id } });
  }
}

async function ensurePipelineStages() {
  const name = "20261201120000_stage_followup_pipeline";
  const checksum = "stage_followup_pipeline_v2_dedupe";
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(22165100)`;

    await tx.leadStage.upsert({
      where: { id: "st_active_rnr" },
      update: { name: "Active/RNR", position: 3, isActive: true, kind: "open", color: "#E11D48" },
      create: {
        id: "st_active_rnr",
        name: "Active/RNR",
        position: 3,
        isActive: true,
        kind: "open",
        color: "#E11D48",
      },
    });
    await tx.leadStage.upsert({
      where: { id: "st_irrelevant" },
      update: { name: "Irrelevant", position: 9, isActive: true, kind: "lost", color: "#9CA3AF" },
      create: {
        id: "st_irrelevant",
        name: "Irrelevant",
        position: 9,
        isActive: true,
        kind: "lost",
        color: "#9CA3AF",
      },
    });

    // Production sometimes already had manually created copies before ensure added the canonical ids.
    await mergeDuplicateStages(tx, "st_active_rnr", isActiveRnrName);
    await mergeDuplicateStages(tx, "st_irrelevant", isIrrelevantName);

    await tx.leadStage.update({
      where: { id: "st_new" },
      data: { position: 1, isActive: true },
    }).catch(() => undefined);
    await tx.leadStage.update({
      where: { id: "st_active" },
      data: { position: 2, isActive: true },
    }).catch(() => undefined);
    await tx.leadStage.update({
      where: { id: "st_interested" },
      data: { position: 4, isActive: true },
    }).catch(() => undefined);
    await tx.leadStage.update({
      where: { id: "st_followup" },
      data: { position: 5, isActive: false },
    }).catch(() => undefined);
    await tx.leadStage.update({
      where: { id: "st_booking" },
      data: { position: 6, isActive: true },
    }).catch(() => undefined);
    await tx.leadStage.update({
      where: { id: "st_converted" },
      data: { position: 7, isActive: true },
    }).catch(() => undefined);
    await tx.leadStage.update({
      where: { id: "st_lost" },
      data: { position: 8, isActive: true },
    }).catch(() => undefined);

    await tx.lead.updateMany({
      where: { stageId: "st_followup", deletedAt: null },
      data: { stageId: "st_active_rnr" },
    });

    // Old per-stage / quotation-phase templates replaced by et_sf_* follow-ups.
    await tx.emailTemplate.updateMany({
      where: {
        OR: [
          {
            id: {
              in: [
                "et_new",
                "et_active",
                "et_interested",
                "et_followup",
                "et_booking",
                "et_converted",
                "et_lost",
              ],
            },
          },
          { id: { startsWith: "et_qf_" } },
        ],
      },
      data: { isActive: false },
    });
    await tx.emailJob.updateMany({
      where: {
        status: "scheduled",
        OR: [
          {
            templateId: {
              in: [
                "et_new",
                "et_active",
                "et_interested",
                "et_followup",
                "et_booking",
                "et_converted",
                "et_lost",
              ],
            },
          },
          { templateId: { startsWith: "et_qf_" } },
        ],
      },
      data: { status: "cancelled", response: "Retired legacy template" },
    });

    await tx.$executeRaw`
      INSERT INTO "_prisma_migrations" (
        id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count
      )
      SELECT
        md5(random()::text || clock_timestamp()::text),
        ${checksum},
        NOW(),
        ${name},
        NULL,
        NULL,
        NOW(),
        1
      WHERE NOT EXISTS (
        SELECT 1 FROM "_prisma_migrations" WHERE migration_name = ${name}
      )
    `;
  });
}
