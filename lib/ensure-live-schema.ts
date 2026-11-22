import { prisma } from "@/lib/db";

let ready: Promise<void> | null = null;

export function ensureLiveSchema() {
  ready ??= apply().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

async function apply() {
  await ensureTodos();
  await ensureActivityNotes();
  await ensureLeadSources();
}

async function ensureTodos() {
  const name = "20261122131000_todos";
  const checksum = "29fd58511f3881eccacd15ade8b998f1768f53b53ec2ccd9cb2ea99442a40661";
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(22163100)`;
    const tables = await tx.$queryRaw<{ exists: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'Todo'
      ) AS exists
    `;
    if (!tables[0]?.exists) {
      await tx.$executeRawUnsafe(`
        DO $$ BEGIN
          CREATE TYPE "TodoStatus" AS ENUM ('open', 'done');
        EXCEPTION
          WHEN duplicate_object THEN NULL;
        END $$;
      `);
      await tx.$executeRawUnsafe(`
        CREATE TABLE "Todo" (
          "id" TEXT NOT NULL,
          "title" TEXT NOT NULL,
          "notes" TEXT NOT NULL DEFAULT '',
          "ownerId" TEXT NOT NULL,
          "status" "TodoStatus" NOT NULL DEFAULT 'open',
          "dueAt" TIMESTAMP(3),
          "remindAt" TIMESTAMP(3),
          "remindedAt" TIMESTAMP(3),
          "completedAt" TIMESTAMP(3),
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL,
          CONSTRAINT "Todo_pkey" PRIMARY KEY ("id")
        )
      `);
      await tx.$executeRawUnsafe(`CREATE INDEX "Todo_ownerId_status_idx" ON "Todo"("ownerId", "status")`);
      await tx.$executeRawUnsafe(`CREATE INDEX "Todo_remindAt_idx" ON "Todo"("remindAt")`);
      await tx.$executeRawUnsafe(`
        ALTER TABLE "Todo" ADD CONSTRAINT "Todo_ownerId_fkey"
        FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
      `);
    }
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

async function ensureActivityNotes() {
  const name = "20261122135000_activity_stage_notes";
  const checksum = "8a1a77ff79ed4662565c7b11cc01c148b745b291c909d077b89d0bcb802adfb1";
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(22163500)`;
    const columns = await tx.$queryRaw<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND (
          (table_name = 'Activity' AND column_name = 'feedback')
          OR (table_name = 'StageHistory' AND column_name = 'note')
        )
    `;
    const present = new Set(columns.map((column) => `${column.table_name}.${column.column_name}`));
    if (!present.has("Activity.feedback")) {
      await tx.$executeRawUnsafe(`ALTER TABLE "Activity" ADD COLUMN IF NOT EXISTS "feedback" TEXT NOT NULL DEFAULT ''`);
    }
    if (!present.has("StageHistory.note")) {
      await tx.$executeRawUnsafe(`ALTER TABLE "StageHistory" ADD COLUMN IF NOT EXISTS "note" TEXT NOT NULL DEFAULT ''`);
    }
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

async function ensureLeadSources() {
  const name = "20261122141000_custom_lead_sources";
  const checksum = "9c326e21bae1b96f53a030a024465f8a101dd1a09b1f10aeb9f9c3de0c7272f7";
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(22164100)`;
    await tx.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "LeadSourceOption" (
        "id" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "builtIn" BOOLEAN NOT NULL DEFAULT false,
        "position" INTEGER NOT NULL DEFAULT 0,
        CONSTRAINT "LeadSourceOption_pkey" PRIMARY KEY ("id")
      )
    `);
    await tx.$executeRawUnsafe(`
      CREATE UNIQUE INDEX IF NOT EXISTS "LeadSourceOption_name_key" ON "LeadSourceOption"("name")
    `);
    await tx.$executeRawUnsafe(`
      INSERT INTO "LeadSourceOption" ("id", "name", "builtIn", "position") VALUES
        ('src_website', 'Website', true, 0),
        ('src_meta', 'Meta Ads', true, 1),
        ('src_google', 'Google Ads', true, 2),
        ('src_manual', 'Manual', true, 3)
      ON CONFLICT ("name") DO NOTHING
    `);
    const source = await tx.$queryRaw<{ udt_name: string }[]>`
      SELECT udt_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'Lead' AND column_name = 'source'
    `;
    if (source[0]?.udt_name && source[0].udt_name !== "text") {
      await tx.$executeRawUnsafe(`
        ALTER TABLE "Lead" ALTER COLUMN "source" TYPE TEXT USING (
          CASE "source"::text
            WHEN 'MetaAds' THEN 'Meta Ads'
            WHEN 'GoogleAds' THEN 'Google Ads'
            ELSE "source"::text
          END
        )
      `);
    }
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
