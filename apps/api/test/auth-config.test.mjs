import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { readAuthConfig } from "../dist/auth/auth.config.js";

test("authentication configuration rejects unsafe or partial settings without secrets", () => {
  const secret = randomBytes(32).toString("hex");
  const valid = { AUTH_SECRET: secret, AUTH_ORIGIN: "http://127.0.0.1:5173" };
  assert.equal(readAuthConfig(valid).secure, false);
  assert.equal(
    readAuthConfig({ ...valid, AUTH_ORIGIN: "https://cherry.example.invalid" })
      .secure,
    true,
  );
  for (const invalid of [
    { AUTH_SECRET: "" },
    { AUTH_SECRET: "short" },
    { AUTH_ORIGIN: "http://public.example.invalid" },
    { AUTH_ORIGIN: "https://cherry.example.invalid/path" },
    { AUTH_ORIGIN: "https://cherry.example.invalid/" },
    { GOOGLE_CLIENT_ID: "partial" },
    { SMTP_PORT: "0" },
    { SMTP_USER: "partial" },
  ]) {
    assert.throws(
      () => readAuthConfig({ ...valid, ...invalid }),
      (error) => {
        assert.equal(error.message.includes(secret), false);
        return true;
      },
    );
  }
});
