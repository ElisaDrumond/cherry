BEGIN;

ALTER TYPE "PlanningStatus" ADD VALUE 'PLANNED';
ALTER TYPE "PlanningStatus" ADD VALUE 'PAUSED';
CREATE TYPE "CivilDatePrecision" AS ENUM ('DAY', 'MONTH');

ALTER TABLE "Project"
  ADD COLUMN "color" TEXT,
  ADD COLUMN "startPrecision" "CivilDatePrecision",
  ADD COLUMN "duePrecision" "CivilDatePrecision";

-- Historical dates remain exact and unchanged; null still means unknown.
UPDATE "Project" SET "startPrecision" = 'DAY' WHERE "startDate" IS NOT NULL;
UPDATE "Project" SET "duePrecision" = 'DAY' WHERE "dueDate" IS NOT NULL;

ALTER TABLE "Project"
  ADD CONSTRAINT "Project_start_precision"
    CHECK (("startDate" IS NULL) = ("startPrecision" IS NULL)
      AND ("startPrecision" IS DISTINCT FROM 'MONTH' OR EXTRACT(DAY FROM "startDate") = 1)),
  ADD CONSTRAINT "Project_due_precision"
    CHECK (("dueDate" IS NULL) = ("duePrecision" IS NULL)
      AND ("duePrecision" IS DISTINCT FROM 'MONTH' OR EXTRACT(DAY FROM "dueDate") = 1)),
  ADD CONSTRAINT "Project_valid_color"
    CHECK ("color" IS NULL OR "color" ~ '^#[0-9A-Fa-f]{6}$');

COMMIT;
