BEGIN;

-- History starts here: existing occurrences keep their current state and
-- completion date, without fabricating transitions that were never recorded.
CREATE TABLE "OccurrenceTransition" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "ownerId" UUID NOT NULL,
  "occurrenceId" UUID NOT NULL,
  "fromStatus" "OccurrenceStatus" NOT NULL,
  "toStatus" "OccurrenceStatus" NOT NULL,
  "occurredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "OccurrenceTransition_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OccurrenceTransition_changes_status"
    CHECK ("fromStatus" <> "toStatus"),
  CONSTRAINT "OccurrenceTransition_ownerId_occurrenceId_fkey"
    FOREIGN KEY ("ownerId", "occurrenceId")
    REFERENCES "TaskOccurrence"("ownerId", "id")
    ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE INDEX "OccurrenceTransition_ownerId_occurrenceId_occurredAt_idx"
  ON "OccurrenceTransition"("ownerId", "occurrenceId", "occurredAt");

COMMIT;
