import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../dist/generated/prisma/client.js";
import { authKey } from "../../dist/auth/auth.storage.js";
import {
  authorizeLatestMagicLink,
  consumeLatestMagicLink,
} from "../../dist/auth/magic-link-intent.js";

if (process.env.CHERRY_DATABASE_TESTS !== "isolated")
  throw new Error("Use test:database.");

test("latest magic link authorization is atomic and purpose-specific", async () => {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  const secret = randomBytes(32).toString("hex");
  const email = "latest-intent@example.invalid";
  const issue = (token, owner) =>
    authorizeLatestMagicLink(prisma, secret, email, token, owner);
  const consume = (token, owner) =>
    consumeLatestMagicLink(prisma, secret, token, owner);
  try {
    await issue("first");
    await issue("second");
    await issue("link", "owner");
    assert.equal(await consume("first"), false);
    assert.equal(await consume("second", "owner"), false);
    assert.equal(await consume("link"), false);
    assert.equal(await consume("link", "other-owner"), false);
    assert.equal(await consume("second"), true);
    assert.equal(await consume("second"), false);
    assert.equal(await consume("link", "owner"), true);

    const tokens = ["concurrent-a", "concurrent-b", "concurrent-c"];
    await Promise.all(tokens.map((token) => issue(token)));
    const results = await Promise.all(tokens.map((token) => consume(token)));
    assert.equal(results.filter(Boolean).length, 1);

    await issue("single-use");
    const replays = await Promise.all([
      consume("single-use"),
      consume("single-use"),
    ]);
    assert.equal(replays.filter(Boolean).length, 1);

    await issue("expired");
    await prisma.magicLinkIntent.updateMany({
      where: { tokenHash: authKey("magic-link:token:expired", secret) },
      data: { expiresAt: new Date(0) },
    });
    assert.equal(await consume("expired"), false);
  } finally {
    await prisma.$disconnect();
  }
});
