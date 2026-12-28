import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canTransition,
  encodeOccurrenceCursor,
  readChecklistMark,
  readOccurrencePatch,
  readOccurrenceQuery,
} from "../dist/planning/occurrences/occurrence-contract.js";

const PLAN = "f0050000-0000-4000-8000-000000000001";
const ID = "f0050000-0000-4000-8000-000000000002";

test("occurrences only follow the approved transitions", () => {
  const statuses = ["TODO", "IN_PROGRESS", "DONE", "CANCELLED"];
  const allowed = Object.fromEntries(
    statuses.map((from) => [
      from,
      statuses.filter((to) => canTransition(from, to)),
    ]),
  );
  assert.deepEqual(allowed, {
    TODO: ["IN_PROGRESS", "DONE", "CANCELLED"],
    IN_PROGRESS: ["TODO", "DONE", "CANCELLED"],
    DONE: ["TODO", "IN_PROGRESS"],
    CANCELLED: ["TODO"],
  });
});

test("occurrence patches are versioned and review sessions only when closing", () => {
  assert.deepEqual(readOccurrencePatch({ version: 1, status: "IN_PROGRESS" }), {
    version: 1,
    status: "IN_PROGRESS",
  });
  for (const status of ["DONE", "CANCELLED"])
    assert.deepEqual(
      readOccurrencePatch({ version: 2, status, expectedFutureSessions: 1 }),
      { version: 2, status, expectedFutureSessions: 1 },
    );
  for (const body of [
    null,
    {},
    { version: 1 },
    { status: "DONE" },
    { version: 0, status: "DONE" },
    { version: 1, status: "LATE" },
    { version: 1, status: "ARCHIVED" },
    { version: 1, status: "toString" },
    { version: 1, status: "TODO", expectedFutureSessions: 0 },
    { version: 1, status: "IN_PROGRESS", expectedFutureSessions: 0 },
    { version: 1, status: "DONE", expectedFutureSessions: -1 },
    { version: 1, status: "DONE", completedAt: "2026-12-26T12:00:00Z" },
    { version: 1, status: "DONE", ownerId: ID },
  ])
    assert.throws(() => readOccurrencePatch(body));
});

test("checklist marks require a version and an explicit boolean", () => {
  assert.deepEqual(readChecklistMark({ version: 3, isDone: false }), {
    version: 3,
    isDone: false,
  });
  for (const body of [
    { version: 1 },
    { isDone: true },
    { version: 1, isDone: "true" },
    { version: 1, isDone: true, status: "DONE" },
  ])
    assert.throws(() => readChecklistMark(body));
});

test("occurrence queries separate archiving from status and scope their cursor", () => {
  assert.deepEqual(readOccurrenceQuery({ actionPlanId: "null" }), {
    actionPlanId: null,
    state: "active",
    status: "all",
    limit: 25,
  });
  const cursor = encodeOccurrenceCursor("CANCELLED", {
    actionPlanId: PLAN,
    state: "archived",
    createdAt: "2026-12-26T12:00:00.000Z",
    id: ID,
    key: "2027-01-11",
  });
  const query = {
    actionPlanId: PLAN,
    state: "archived",
    status: "CANCELLED",
    cursor,
  };
  assert.equal(readOccurrenceQuery(query).after.id, ID);
  assert.equal(readOccurrenceQuery(query).after.key, "2027-01-11");
  for (const change of [
    { actionPlanId: undefined },
    { actionPlanId: "null" },
    { state: "active" },
    { status: "DONE" },
    { status: undefined },
    { status: "ARCHIVED" },
    { cursor: cursor.split(".")[2] },
    { cursor: cursor.replace("2027-01-11", "today") },
    { cursor: `${cursor}.extra` },
    { cursor: "CANCELLED." },
    { limit: "101" },
    { ownerId: ID },
  ])
    assert.throws(() => readOccurrenceQuery({ ...query, ...change }));
});
