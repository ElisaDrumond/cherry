import type { PrismaClient } from "../generated/prisma/client";

export async function recordLogin(
  prisma: PrismaClient,
  userId: string,
  createdAt: Date,
): Promise<void> {
  // Min/max make overlapping successful logins order-independent.
  await prisma.$executeRaw`
    UPDATE "User"
    SET "firstLoginAt" = LEAST(COALESCE("firstLoginAt", ${createdAt}), ${createdAt}),
        "lastLoginAt" = GREATEST(COALESCE("lastLoginAt", ${createdAt}), ${createdAt}),
        "updatedAt" = GREATEST("updatedAt", ${createdAt})
    WHERE id = ${userId}::uuid
  `;
}
