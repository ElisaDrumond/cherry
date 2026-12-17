import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatCooldown,
  nextEmailCooldown,
  parseEmailCooldown,
  remainingSeconds,
} from "../src/features/auth/email-cooldown.ts";

test("email resend cooldown grows and resets after inactivity", () => {
  const first = nextEmailCooldown(null, 1000);
  assert.equal(remainingSeconds(first, 1000), 30);
  assert.equal(remainingSeconds(first, 30999), 1);
  assert.equal(remainingSeconds(first, 31000), 0);
  const second = nextEmailCooldown(first, 31000);
  assert.equal(remainingSeconds(second, 31000), 60);
  const third = nextEmailCooldown(second, 91000);
  assert.equal(remainingSeconds(third, 91000), 900);
  assert.deepEqual(nextEmailCooldown(third, third.retryAt), {
    attempts: 1,
    requestedAt: third.retryAt,
    retryAt: third.retryAt + 30000,
  });
  assert.equal(formatCooldown(900), "15:00");
  assert.equal(formatCooldown(61), "1:01");
  assert.equal(formatCooldown(9), "0:09");
});

test("reload restores only valid cooldown data, without account identifiers", () => {
  const state = nextEmailCooldown(null, 1000);
  assert.deepEqual(parseEmailCooldown(JSON.stringify(state)), state);
  for (const invalid of [
    null,
    "not json",
    "{}",
    '{"attempts":0,"requestedAt":1000,"retryAt":31000}',
    '{"attempts":1,"requestedAt":1000,"retryAt":999999}',
  ])
    assert.equal(parseEmailCooldown(invalid), null);
});
