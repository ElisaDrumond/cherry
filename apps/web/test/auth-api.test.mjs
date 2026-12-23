import assert from "node:assert/strict";
import { test } from "node:test";
import {
  profile,
  capabilities,
  methods,
  sessions,
} from "../src/features/auth/auth-api.ts";
import { AuthError, request } from "../src/shared/api/http.ts";

test("authentication client keeps credentials same-origin and validates private responses", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/api/v1/me");
    assert.equal(options.credentials, "same-origin");
    assert.equal(options.cache, "no-store");
    return Response.json({
      id: "canonical-user",
      email: "fixture@example.invalid",
      timezone: "America/Sao_Paulo",
      createdAt: "2026-12-17T10:00:00.000Z",
      firstLoginAt: "2026-12-17T10:00:01.000Z",
      lastLoginAt: "2026-12-17T11:00:00.000Z",
      onboardingCompletedAt: null,
    });
  });
  assert.deepEqual(await profile(), {
    id: "canonical-user",
    email: "fixture@example.invalid",
    timezone: "America/Sao_Paulo",
    createdAt: "2026-12-17T10:00:00.000Z",
    firstLoginAt: "2026-12-17T10:00:01.000Z",
    lastLoginAt: "2026-12-17T11:00:00.000Z",
    onboardingCompletedAt: null,
  });
  fetch.mock.mockImplementation(
    async () => new Response(null, { status: 401 }),
  );
  await assert.rejects(
    profile(),
    (error) => error instanceof AuthError && error.status === 401,
  );
  fetch.mock.mockImplementation(
    async () => new Response(null, { status: 403 }),
  );
  await assert.rejects(
    () => request("/auth/link/google", "POST"),
    /Entre novamente/,
  );
  for (const malformed of [null, {}, [null], { id: 1, email: false }]) {
    fetch.mock.mockImplementation(async () => Response.json(malformed));
    await assert.rejects(profile());
    await assert.rejects(capabilities());
    await assert.rejects(methods());
    await assert.rejects(sessions());
  }
});

test("profile falls back to UTC when the API timezone is missing or not a string", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch");
  for (const timezone of [undefined, null, 42]) {
    fetch.mock.mockImplementation(async () =>
      Response.json({
        id: "canonical-user",
        email: "fixture@example.invalid",
        timezone,
      }),
    );
    assert.equal((await profile()).timezone, "UTC");
  }
});
