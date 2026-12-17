BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Task" ADD CONSTRAINT "Task_positive_estimate"
  CHECK ("estimateMinutes" IS NULL OR "estimateMinutes" > 0);

ALTER TABLE "RecurrenceRule" ADD CONSTRAINT "RecurrenceRule_valid_bounds"
  CHECK ("interval" > 0 AND "ruleVersion" > 0
    AND ("endDate" IS NULL OR "endDate" >= "startDate")
    AND "weekdays" IS NOT NULL AND "weekdays" <@ ARRAY[1,2,3,4,5,6,7]
    AND ("monthDay" IS NULL OR "monthDay" BETWEEN 1 AND 31));

ALTER TABLE "TaskOccurrence" ADD CONSTRAINT "TaskOccurrence_completion_timestamp"
  CHECK (("status" = 'DONE') = ("completedAt" IS NOT NULL));

ALTER TABLE "Session" ADD CONSTRAINT "Session_positive_interval"
  CHECK (isfinite("startAt") AND isfinite("endAt") AND "endAt" > "startAt");

-- Adjacent intervals are allowed. PostgreSQL arbitrates concurrent inserts.
ALTER TABLE "Session" ADD CONSTRAINT "Session_no_active_overlap"
  EXCLUDE USING gist (
    "ownerId" WITH =,
    tstzrange("startAt", "endAt", '[)') WITH &&
  ) WHERE ("status" = 'SCHEDULED');

ALTER TABLE "AvailabilityRule" ADD CONSTRAINT "AvailabilityRule_iso_weekday"
  CHECK ("weekday" BETWEEN 1 AND 7);

ALTER TABLE "OutboxEvent" ADD CONSTRAINT "OutboxEvent_nonnegative_attempts"
  CHECK ("attempts" >= 0);

ALTER TABLE "EventMapping" ADD CONSTRAINT "EventMapping_positive_common_version"
  CHECK ("lastCommonVersion" IS NULL OR "lastCommonVersion" > 0);

CREATE UNIQUE INDEX "GoogleConnection_one_active_owner"
  ON "GoogleConnection" ("ownerId") WHERE "isActive";

CREATE UNIQUE INDEX "EventMapping_one_active_session"
  ON "EventMapping" ("connectionId", "sessionId") WHERE "isActive";

-- Fields maintained by future application writes must remain positive.
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'User', 'Area', 'Project', 'ActionPlan', 'Task', 'ChecklistItem',
    'TaskOccurrence', 'ChecklistItemState', 'Session', 'AvailabilityRule',
    'GoogleConnection', 'EventMapping', 'OutboxEvent'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK ("version" > 0)',
      table_name, table_name || '_positive_version');
  END LOOP;
END $$;

COMMIT;
