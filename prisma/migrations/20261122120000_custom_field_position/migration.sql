ALTER TABLE "CustomField" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

WITH ranked AS (
  SELECT id, (ROW_NUMBER() OVER (PARTITION BY "group" ORDER BY label ASC) - 1)::int AS pos
  FROM "CustomField"
)
UPDATE "CustomField" AS f
SET "position" = ranked.pos
FROM ranked
WHERE f.id = ranked.id;
