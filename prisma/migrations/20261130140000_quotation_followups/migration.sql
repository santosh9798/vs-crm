-- Quotation follow-up threading + manual "lead replied" stop.
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "emailRepliedAt" TIMESTAMP(3);

ALTER TABLE "EmailJob" ADD COLUMN IF NOT EXISTS "quotationId" TEXT;
ALTER TABLE "EmailJob" ADD COLUMN IF NOT EXISTS "inReplyTo" TEXT NOT NULL DEFAULT '';
ALTER TABLE "EmailJob" ADD COLUMN IF NOT EXISTS "messageSubject" TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS "EmailJob_status_scheduledAt_idx" ON "EmailJob"("status", "scheduledAt");
CREATE INDEX IF NOT EXISTS "EmailJob_quotationId_idx" ON "EmailJob"("quotationId");

DO $$ BEGIN
  ALTER TABLE "EmailJob" ADD CONSTRAINT "EmailJob_quotationId_fkey"
  FOREIGN KEY ("quotationId") REFERENCES "Quotation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
