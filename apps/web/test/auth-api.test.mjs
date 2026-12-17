import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AuthError,
  request,
  profile,
  capabilities,
  methods,
  sessions,
} from "../src/auth-api.ts";

test("authentication client keeps credentials same-origin and validates private responses", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/api/v1/me");
    assert.equal(options.credentials, "same-origin");
    assert.equal(options.cache, "no-store");
    return Response.json({
      id: "canonical-user",
      email: "fixture@example.invalid",
    });
  });
  assert.deepEqual(await profile(), {
    id: "canonical-user",
    email: "fixture@example.invalid",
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
