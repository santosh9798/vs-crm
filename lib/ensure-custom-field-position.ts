import { prisma } from "@/lib/db";

const MIGRATION = "20261122120000_custom_field_position";
const CHECKSUM = "8ddd739bb731735df862ce779fad3aa52c96fed3940842cd6ad6f9af24400a55";

let ready: Promise<void> | null = null;

export function ensureCustomFieldPosition() {
  ready ??= apply().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

async function apply() {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(22163200)`;
    const columns = await tx.$queryRaw<{ exists: boolean }[]>`
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'CustomField'
          AND column_name = 'position'
      ) AS exists
    `;
    if (!columns[0]?.exists) {
      await tx.$executeRawUnsafe(`ALTER TABLE "CustomField" ADD COLUMN IF NOT EXISTS "position" INTEGER NOT NULL DEFAULT 0`);
      const rows = await tx.$queryRaw<{ id: string; group: string }[]>`
        SELECT id, "group" FROM "CustomField" ORDER BY "group" ASC, label ASC
      `;
      let group = "";
      let position = 0;
      for (const row of rows) {
        if (row.group !== group) {
          group = row.group;
          position = 0;
        }
        await tx.$executeRaw`UPDATE "CustomField" SET "position" = ${position} WHERE id = ${row.id}`;
        position += 1;
      }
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
