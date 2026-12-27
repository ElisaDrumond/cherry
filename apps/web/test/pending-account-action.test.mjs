import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  PENDING_ACTION_KEY,
  clearPendingAction,
  savePendingAction,
  takePendingAction,
} from "../src/features/account/pending-account-action.ts";

const now = 1_800_000_000_000;
const remove = { kind: "remove-method", targetId: "method-1" };
let store;

beforeEach(() => {
  store = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
      removeItem: (key) => store.delete(key),
    },
  });
});

test("gives the action back once, to the same user", () => {
  savePendingAction("user-1", remove, now);
  assert.deepEqual(takePendingAction("user-1", now + 1000), remove);
  assert.equal(takePendingAction("user-1", now + 1000), null);

  savePendingAction("user-1", { kind: "link-google" }, now);
  assert.deepEqual(takePendingAction("user-1", now), { kind: "link-google" });
});

test("stores nothing besides the action, its owner and the time", () => {
  savePendingAction("user-1", remove, now);
  assert.deepEqual(JSON.parse(store.get(PENDING_ACTION_KEY)), {
    userId: "user-1",
    savedAt: now,
    kind: "remove-method",
    targetId: "method-1",
  });
});

test("signing in as another user discards the action", () => {
  savePendingAction("user-1", remove, now);
  assert.equal(takePendingAction("user-2", now), null);
  assert.equal(takePendingAction("user-1", now), null);
});

test("an action older than 15 minutes or malformed is discarded", () => {
  savePendingAction("user-1", remove, now);
  assert.deepEqual(takePendingAction("user-1", now + 900_000), remove);
  savePendingAction("user-1", remove, now);
  assert.equal(takePendingAction("user-1", now + 900_001), null);
  assert.equal(store.size, 0);

  const base = { userId: "user-1", savedAt: now };
  for (const value of [
    "{",
    "null",
    "[]",
    JSON.stringify({ ...base, kind: "delete-account", targetId: "x" }),
    JSON.stringify({ ...base, kind: "remove-method" }),
    JSON.stringify({ ...base, kind: "remove-method", targetId: 3 }),
    JSON.stringify({ ...base, savedAt: "now", kind: "link-email" }),
    JSON.stringify({ ...base, savedAt: now + 1, kind: "link-email" }),
  ]) {
    store.set(PENDING_ACTION_KEY, value);
    assert.equal(takePendingAction("user-1", now), null, value);
    assert.equal(store.size, 0);
  }
});

test("clears the action and survives unavailable storage", () => {
  savePendingAction("user-1", remove, now);
  clearPendingAction();
  assert.equal(takePendingAction("user-1", now), null);

  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new Error("blocked");
    },
  });
  savePendingAction("user-1", remove, now);
  clearPendingAction();
  assert.equal(takePendingAction("user-1", now), null);
});
