CREATE TABLE "LeadSourceOption" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "builtIn" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "LeadSourceOption_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LeadSourceOption_name_key" ON "LeadSourceOption"("name");

INSERT INTO "LeadSourceOption" ("id", "name", "builtIn", "position") VALUES
    ('src_website', 'Website', true, 0),
    ('src_meta', 'Meta Ads', true, 1),
    ('src_google', 'Google Ads', true, 2),
    ('src_manual', 'Manual', true, 3);

ALTER TABLE "Lead" ALTER COLUMN "source" TYPE TEXT USING (
    CASE "source"::text
        WHEN 'MetaAds' THEN 'Meta Ads'
        WHEN 'GoogleAds' THEN 'Google Ads'
        ELSE "source"::text
    END
);
