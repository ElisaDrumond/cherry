-- Stable fixture for the FND-04 schema, before authentication migrations.
-- Only used in the disposable cherry_upgrade database.
BEGIN;

INSERT INTO "User" (id, email, timezone, locale) VALUES
  ('f0040000-0000-4000-8000-000000000001', 'upgrade.one@example.invalid', 'America/Sao_Paulo', 'pt-BR'),
  ('f0040000-0000-4000-8000-000000000002', 'upgrade.two@example.invalid', 'UTC', 'en-US');

INSERT INTO "AuthIdentity" (id, "userId", provider, issuer, subject) VALUES
  ('f0040000-0000-4000-8000-000000000003', 'f0040000-0000-4000-8000-000000000001', 'google', 'https://accounts.google.com', 'pre-upgrade-controlled');

INSERT INTO "Area" (id, "ownerId", name) VALUES
  ('f0040000-0000-4000-8000-000000000004', 'f0040000-0000-4000-8000-000000000001', 'Upgrade fixture');

INSERT INTO "Project" (id, "ownerId", "areaId", title, "startDate") VALUES
  ('f0040000-0000-4000-8000-000000000005', 'f0040000-0000-4000-8000-000000000001', 'f0040000-0000-4000-8000-000000000004', 'Preserve existing project', '2027-01-15');

INSERT INTO "ActionPlan" (id, "ownerId", "projectId", title, "dueDate") VALUES
  ('f0040000-0000-4000-8000-000000000006', 'f0040000-0000-4000-8000-000000000001', 'f0040000-0000-4000-8000-000000000005', 'Preserve existing plan', '2027-02-15');

INSERT INTO "Task" (id, "ownerId", "actionPlanId", title, "estimateMinutes") VALUES
  ('f0040000-0000-4000-8000-000000000007', 'f0040000-0000-4000-8000-000000000001', 'f0040000-0000-4000-8000-000000000006', 'Preserve existing task', 30);

INSERT INTO "TaskOccurrence" (id, "ownerId", "taskId", "recurrenceKey", "plannedDate") VALUES
  ('f0040000-0000-4000-8000-000000000008', 'f0040000-0000-4000-8000-000000000001', 'f0040000-0000-4000-8000-000000000007', 'single', '2027-01-11');

INSERT INTO "TaskOccurrence" (id, "ownerId", "taskId", "recurrenceKey", status, "completedAt") VALUES
  ('f0040000-0000-4000-8000-000000000010', 'f0040000-0000-4000-8000-000000000001', 'f0040000-0000-4000-8000-000000000007', '2027-01-04', 'DONE', '2027-01-04T12:00:00Z');

INSERT INTO "Session" (id, "ownerId", "occurrenceId", "startAt", "endAt", timezone) VALUES
  ('f0040000-0000-4000-8000-000000000009', 'f0040000-0000-4000-8000-000000000001', 'f0040000-0000-4000-8000-000000000008', '2027-01-11T12:00:00Z', '2027-01-11T12:30:00Z', 'America/Sao_Paulo');

COMMIT;
