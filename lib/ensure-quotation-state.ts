import { prisma } from "@/lib/db";

const MIGRATION = "20261116044500_quotation_item_state";
const CHECKSUM = "783f0ca5540ce2bcd3ede0070a285757fadb9bac0d3eab3adafdd06986868dea";

let ready: Promise<void> | null = null;

export function ensureQuotationItemState() {
  ready ??= apply().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

async function apply() {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(16044500)`;
    const columns = await tx.$queryRaw<{ exists: boolean }[]>`
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'QuotationItem'
          AND column_name = 'state'
      ) AS exists
    `;
    if (!columns[0]?.exists) {
      await tx.$executeRawUnsafe(`ALTER TABLE "QuotationItem" ADD COLUMN IF NOT EXISTS "state" TEXT`);
    }
    await tx.$executeRaw`
      INSERT INTO "_prisma_migrations" (
        id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count
      )
      SELECT
        md5(random()::text || clock_timestamp()::text),
        ${CHECKSUM},
        NOW(),
        ${MIGRATION},
        NULL,
        NULL,
        NOW(),
        1
      WHERE NOT EXISTS (
        SELECT 1 FROM "_prisma_migrations" WHERE migration_name = ${MIGRATION}
      )
    `;
  });
}
