import type { PrismaClient } from "../generated/prisma/client";
import { authKey } from "./auth.storage";

export const MAGIC_LINK_TTL_SECONDS = 900;

export async function authorizeLatestMagicLink(
  prisma: PrismaClient,
  secret: string,
  email: string,
  token: string,
  linkUserId?: string,
): Promise<void> {
  const purpose = linkUserId ? "link" : "login";
  const scopeHash = authKey(
    `magic-link:scope:${purpose}:${email.trim().toLowerCase()}`,
    secret,
  );
  const tokenHash = authKey(`magic-link:token:${token}`, secret);
  const linkOwnerHash = linkUserId
    ? authKey(`magic-link:owner:${linkUserId}`, secret)
    : null;
  // The unique scope serializes competing issuances in PostgreSQL.
  await prisma.$executeRaw`
    INSERT INTO "MagicLinkIntent" ("scopeHash", "tokenHash", "linkOwnerHash", "expiresAt")
    VALUES (${scopeHash}, ${tokenHash}, ${linkOwnerHash},
      now() + ${MAGIC_LINK_TTL_SECONDS}::integer * interval '1 second')
    ON CONFLICT ("scopeHash") DO UPDATE SET
      "tokenHash" = EXCLUDED."tokenHash",
      "linkOwnerHash" = EXCLUDED."linkOwnerHash",
      "expiresAt" = EXCLUDED."expiresAt"
  `;
}

export async function consumeLatestMagicLink(
  prisma: PrismaClient,
  secret: string,
  token: string,
  linkUserId?: string,
): Promise<boolean> {
  const result = await prisma.magicLinkIntent.deleteMany({
    where: {
      tokenHash: authKey(`magic-link:token:${token}`, secret),
      linkOwnerHash: linkUserId
        ? authKey(`magic-link:owner:${linkUserId}`, secret)
        : null,
      expiresAt: { gt: new Date() },
    },
  });
  return result.count === 1;
}
