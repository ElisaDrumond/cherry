BEGIN;

-- AlterTable
ALTER TABLE "AuthIdentity" ADD COLUMN     "accessToken" TEXT,
ADD COLUMN     "accessTokenExpiresAt" TIMESTAMPTZ(3),
ADD COLUMN     "idToken" TEXT,
ADD COLUMN     "password" TEXT,
ADD COLUMN     "refreshToken" TEXT,
ADD COLUMN     "refreshTokenExpiresAt" TIMESTAMPTZ(3),
ADD COLUMN     "scope" TEXT,
ALTER COLUMN "issuer" SET DEFAULT '';

-- CreateTable
CREATE TABLE "AuthPrincipal" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthPrincipal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthStore" (
    "keyHash" VARCHAR(64) NOT NULL,
    "ciphertext" TEXT,
    "counter" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "ownerId" UUID,
    "sessionId" UUID,
    "sessionCreatedAt" TIMESTAMPTZ(3),

    CONSTRAINT "AuthStore_pkey" PRIMARY KEY ("keyHash")
);

-- CreateIndex
CREATE UNIQUE INDEX "AuthPrincipal_email_key" ON "AuthPrincipal"("email");

-- CreateIndex
CREATE INDEX "AuthStore_ownerId_expiresAt_idx" ON "AuthStore"("ownerId", "expiresAt");

-- CreateIndex
CREATE INDEX "AuthStore_expiresAt_idx" ON "AuthStore"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "AuthIdentity_provider_subject_key" ON "AuthIdentity"("provider", "subject");

-- AddForeignKey
ALTER TABLE "AuthPrincipal" ADD CONSTRAINT "AuthPrincipal_id_fkey" FOREIGN KEY ("id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AuthStore" ADD CONSTRAINT "AuthStore_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- The provider's operational principal shares the canonical Cherry UUID.
CREATE FUNCTION cherry_create_auth_user() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "User" (id,email,timezone,locale)
  VALUES (NEW.id,NEW.email,'UTC','pt-BR') ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER "AuthPrincipal_create_user" BEFORE INSERT ON "AuthPrincipal"
FOR EACH ROW EXECUTE FUNCTION cherry_create_auth_user();

CREATE FUNCTION cherry_auth_issuer() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.issuer = '' THEN
    IF NEW.provider <> 'google' THEN RAISE EXCEPTION 'Unsupported login provider'; END IF;
    NEW.issuer := 'https://accounts.google.com';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "AuthIdentity_assign_issuer" BEFORE INSERT ON "AuthIdentity"
FOR EACH ROW EXECUTE FUNCTION cherry_auth_issuer();

ALTER TABLE "AuthIdentity" ADD CONSTRAINT "AuthIdentity_no_provider_secrets"
CHECK ("accessToken" IS NULL AND "refreshToken" IS NULL AND "idToken" IS NULL AND password IS NULL);

-- These attributes define an immutable external identity, never an email merge.
CREATE FUNCTION cherry_auth_identity_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (OLD."userId",OLD.issuer,OLD.subject,OLD.provider) IS DISTINCT FROM
     (NEW."userId",NEW.issuer,NEW.subject,NEW.provider) THEN
    RAISE EXCEPTION 'External identity cannot be transferred' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "AuthIdentity_immutable" BEFORE UPDATE ON "AuthIdentity"
FOR EACH ROW EXECUTE FUNCTION cherry_auth_identity_immutable();

COMMIT;
