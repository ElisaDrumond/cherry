BEGIN;

ALTER TABLE "ActionPlan"
  ADD COLUMN "startDate" DATE,
  ADD COLUMN "startPrecision" "CivilDatePrecision",
  ADD COLUMN "duePrecision" "CivilDatePrecision";

-- Preserve historical deadlines as exact days, without fabricating a start.
UPDATE "ActionPlan" SET "duePrecision" = 'DAY' WHERE "dueDate" IS NOT NULL;

ALTER TABLE "ActionPlan"
  ADD CONSTRAINT "ActionPlan_start_precision"
    CHECK (("startDate" IS NULL) = ("startPrecision" IS NULL)
      AND ("startPrecision" IS DISTINCT FROM 'MONTH' OR EXTRACT(DAY FROM "startDate") = 1)),
  ADD CONSTRAINT "ActionPlan_due_precision"
    CHECK (("dueDate" IS NULL) = ("duePrecision" IS NULL)
      AND ("duePrecision" IS DISTINCT FROM 'MONTH' OR EXTRACT(DAY FROM "dueDate") = 1));

CREATE INDEX "ActionPlan_ownerId_projectId_position_id_idx"
  ON "ActionPlan"("ownerId", "projectId", position, id);

COMMIT;
