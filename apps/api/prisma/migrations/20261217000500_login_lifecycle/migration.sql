BEGIN;

ALTER TABLE "User"
  ADD COLUMN "firstLoginAt" TIMESTAMPTZ(3),
  ADD COLUMN "lastLoginAt" TIMESTAMPTZ(3),
  ADD COLUMN "onboardingCompletedAt" TIMESTAMPTZ(3);

-- Historical first logins cannot be reconstructed from expiring session storage.
-- Existing users start with unknown login dates; the next login records evidence.
COMMIT;
