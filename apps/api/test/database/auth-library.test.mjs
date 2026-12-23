import assert from "node:assert/strict";
import process from "node:process";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../dist/generated/prisma/client.js";
import {
  createAuthentication,
  authOperation,
} from "../../dist/auth/auth.factory.js";
import { readAuthConfig } from "../../dist/auth/auth.config.js";

if (process.env.CHERRY_DATABASE_TESTS !== "isolated")
  throw new Error("Use test:database.");

test("Better Auth magic links use encrypted storage and atomic consumption", async () => {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  const config = readAuthConfig({
    AUTH_SECRET: randomBytes(32).toString("hex"),
    AUTH_ORIGIN: "http://127.0.0.1:5173",
  });
  const tokens = [];
  const auth = createAuthentication(prisma, config, async (_email, url) =>
    tokens.push(url.split("token=")[1]),
  );
  const headers = new globalThis.Headers({ origin: config.origin });
  try {
    await auth.api.signInMagicLink({
      body: { email: "auth-library@example.invalid" },
      headers,
    });
    const response = await authOperation.run({ emailConfirmation: true }, () =>
      auth.api.magicLinkVerify({
        query: { token: tokens[0] },
        headers,
        asResponse: true,
      }),
    );
    assert.equal(response.status, 200, await response.clone().text());
    const body = await response.json();
    assert.equal(await prisma.user.count({ where: { id: body.user.id } }), 1);
    assert.equal(
      await prisma.authIdentity.count({
        where: { userId: body.user.id, provider: "email" },
      }),
      1,
    );
    const cookie = response.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    const session = await auth.api.getSession({
      headers: new globalThis.Headers({ cookie }),
    });
    assert.equal(session.user.id, body.user.id);
    const rows = await prisma.authStore.findMany({
      where: { ownerId: body.user.id },
    });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].ciphertext.includes(body.token), false);
    assert.equal(rows[0].keyHash.includes(body.token), false);
    const replay = await authOperation.run({ emailConfirmation: true }, () =>
      auth.api.magicLinkVerify({
        query: { token: tokens[0] },
        headers,
        asResponse: true,
      }),
    );
    assert.notEqual(replay.status, 200);
    await auth.api.signInMagicLink({
      body: { email: "auth-library@example.invalid" },
      headers,
    });
    const results = await Promise.all(
      [1, 2].map(() =>
        authOperation.run({ emailConfirmation: true }, () =>
          auth.api.magicLinkVerify({
            query: { token: tokens[1] },
            headers,
            asResponse: true,
          }),
        ),
      ),
    );
    assert.equal(results.filter((result) => result.status === 200).length, 1);
    const secureTokens = [];
    const secureConfig = {
      ...config,
      secret: randomBytes(32).toString("hex"),
      origin: "https://auth-fixture.example.invalid",
      secure: true,
    };
    const secureAuth = createAuthentication(
      prisma,
      secureConfig,
      async (_email, url) => {
        secureTokens.push(url.split("token=")[1]);
      },
    );
    const secureHeaders = new globalThis.Headers({
      origin: secureConfig.origin,
    });
    await secureAuth.api.signInMagicLink({
      body: { email: "secure-cookie@example.invalid" },
      headers: secureHeaders,
    });
    const secureResponse = await authOperation.run(
      { emailConfirmation: true },
      () =>
        secureAuth.api.magicLinkVerify({
          query: { token: secureTokens[0] },
          headers: secureHeaders,
          asResponse: true,
        }),
    );
    assert.equal(secureResponse.status, 200);
    const secureCookie = secureResponse.headers
      .getSetCookie()
      .find((cookie) => cookie.includes("session_token="));
    assert.match(secureCookie, /; Secure/i);
    assert.match(secureCookie, /; HttpOnly/i);
    assert.match(secureCookie, /; SameSite=Lax/i);
    const secureSession = await secureAuth.api.getSession({
      headers: new globalThis.Headers({ cookie: secureCookie.split(";")[0] }),
    });

    const sessionDuration =
      new Date(secureSession.session.expiresAt).getTime() -
      new Date(secureSession.session.createdAt).getTime();

    const expectedDuration = 24 * 60 * 60 * 1000;

    assert.ok(
      sessionDuration <= expectedDuration &&
        sessionDuration >= expectedDuration - 100,
      `Unexpected session duration: ${sessionDuration}ms`,
    );
  } finally {
    await prisma.$disconnect();
  }
});
