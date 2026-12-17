import { createHmac } from "node:crypto";
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import type { PrismaClient } from "../generated/prisma/client";
import { describeSessionDevice } from "./session-device";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function authKey(key: string, secret: string): string {
  return createHmac("sha256", secret).update(key).digest("hex");
}

export function createAuthStorage(prisma: PrismaClient, secret: string) {
  async function unpack(
    row: { ciphertext: string | null; counter: number; expiresAt: Date } | null,
  ) {
    if (!row || row.expiresAt.getTime() <= Date.now()) return null;
    if (row.ciphertext === null) return String(row.counter);
    return symmetricDecrypt({ key: secret, data: row.ciphertext });
  }
  return {
    async sessionDevice(row: {
      ciphertext: string | null;
      sessionId: string | null;
      expiresAt: Date;
    }) {
      try {
        if (!row.ciphertext || row.expiresAt.getTime() <= Date.now())
          return describeSessionDevice(null);
        const value: unknown = JSON.parse(
          await symmetricDecrypt({ key: secret, data: row.ciphertext }),
        );
        if (
          record(value) &&
          record(value.session) &&
          value.session.id === row.sessionId
        )
          return describeSessionDevice(value.session.userAgent);
      } catch {
        // Missing or unreadable metadata must not disclose stored credentials.
      }
      return describeSessionDevice(null);
    },
    async get(key: string) {
      return unpack(
        await prisma.authStore.findUnique({
          where: { keyHash: authKey(key, secret) },
        }),
      );
    },
    async getAndDelete(key: string) {
      const rows = await prisma.$queryRaw<
        Array<{ ciphertext: string | null; counter: number; expiresAt: Date }>
      >`
        DELETE FROM "AuthStore" WHERE "keyHash"=${authKey(key, secret)}
        RETURNING ciphertext, counter, "expiresAt"`;
      return unpack(rows[0] ?? null);
    },
    async set(key: string, value: string, ttl = 86400) {
      const ciphertext = await symmetricEncrypt({ key: secret, data: value });
      const data = {
        ciphertext,
        expiresAt: new Date(Date.now() + ttl * 1000),
        ownerId: null as string | null,
        sessionId: null as string | null,
        sessionCreatedAt: null as Date | null,
      };
      try {
        const parsed: unknown = JSON.parse(value);
        if (
          record(parsed) &&
          record(parsed.session) &&
          typeof parsed.session.userId === "string" &&
          typeof parsed.session.id === "string" &&
          typeof parsed.session.createdAt === "string"
        ) {
          data.ownerId = parsed.session.userId;
          data.sessionId = parsed.session.id;
          data.sessionCreatedAt = new Date(parsed.session.createdAt);
        }
      } catch {
        /* Non-JSON values are also part of the storage contract. */
      }
      await prisma.authStore.upsert({
        where: { keyHash: authKey(key, secret) },
        create: { keyHash: authKey(key, secret), ...data },
        update: data,
      });
    },
    async delete(key: string) {
      await prisma.authStore.deleteMany({
        where: { keyHash: authKey(key, secret) },
      });
    },
    async increment(key: string, ttl: number) {
      const rows = await prisma.$queryRaw<Array<{ counter: number }>>`
        INSERT INTO "AuthStore" ("keyHash",counter,"expiresAt")
        VALUES (${authKey(key, secret)},1,${new Date(Date.now() + ttl * 1000)})
        ON CONFLICT ("keyHash") DO UPDATE SET
          counter=CASE WHEN "AuthStore"."expiresAt" <= now() THEN 1 ELSE "AuthStore".counter+1 END,
          "expiresAt"=CASE WHEN "AuthStore"."expiresAt" <= now() THEN EXCLUDED."expiresAt" ELSE "AuthStore"."expiresAt" END
        RETURNING counter`;
      return rows[0].counter;
    },
  };
}
