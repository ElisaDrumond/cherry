BEGIN;

-- generatedThrough: last civil day already covered by the generator.
-- pausedOn: civil day on which the task or one of its parents was archived.
-- Existing rules start as not generated and not paused.
ALTER TABLE "RecurrenceRule"
  ADD COLUMN "generatedThrough" DATE,
  ADD COLUMN "pausedOn" DATE;

ALTER TABLE "RecurrenceRule" ADD CONSTRAINT "RecurrenceRule_frequency_fields"
  CHECK (("frequency" = 'WEEKLY') = (cardinality("weekdays") > 0)
    AND ("frequency" = 'MONTHLY') = ("monthDay" IS NOT NULL));

COMMIT;
