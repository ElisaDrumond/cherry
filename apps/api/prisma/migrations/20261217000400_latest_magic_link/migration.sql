BEGIN;

CREATE TABLE "MagicLinkIntent" (
    "scopeHash" VARCHAR(64) NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "linkOwnerHash" VARCHAR(64),
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "MagicLinkIntent_pkey" PRIMARY KEY ("scopeHash")
);

CREATE UNIQUE INDEX "MagicLinkIntent_tokenHash_key" ON "MagicLinkIntent"("tokenHash");
CREATE INDEX "MagicLinkIntent_expiresAt_idx" ON "MagicLinkIntent"("expiresAt");

COMMIT;
