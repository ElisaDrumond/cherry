BEGIN;

ALTER TABLE "Area" ADD COLUMN "archivedAt" TIMESTAMPTZ(3);

-- Existing areas remain active. The project foreign key is unchanged.
COMMIT;
