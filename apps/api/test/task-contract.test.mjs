import assert from "node:assert/strict";
import { test } from "node:test";
import {
  encodeTaskCursor,
  readTaskCreate,
  readTaskPatch,
  readTaskQuery,
} from "../dist/planning/tasks/task-contract.js";

const PLAN = "f0050000-0000-4000-8000-000000000001";
const ID = "f0050000-0000-4000-8000-000000000002";

test("tasks validate optional fields, exact due days and checklist limits", () => {
  assert.deepEqual(readTaskCreate({ title: "  Study  " }), {
    title: "Study",
    actionPlanId: null,
  });
  assert.deepEqual(
    readTaskCreate({
      title: "Study",
      actionPlanId: PLAN,
      notes: " ",
      dueDate: "2028-02-29",
      priority: "HIGH",
      estimateMinutes: 1,
      checklist: [{ label: " Read " }],
    }),
    {
      title: "Study",
      actionPlanId: PLAN,
      notes: null,
      dueDate: new Date("2028-02-29T00:00:00.000Z"),
      priority: "HIGH",
      estimateMinutes: 1,
      checklist: [{ label: "Read" }],
    },
  );
  for (const change of [
    { title: undefined },
    { title: " " },
    { title: "x".repeat(121) },
    { notes: "x".repeat(10001) },
    { dueDate: "2028-02" },
    { dueDate: "2027-02-29" },
    { priority: "URGENT" },
    { estimateMinutes: 0 },
    { estimateMinutes: 1.5 },
    { estimateMinutes: "30" },
    { checklist: {} },
    { checklist: [{ label: " " }] },
    { checklist: [{ label: "x".repeat(201) }] },
    { checklist: [{ label: "x", id: ID }] },
    { checklist: [{ label: "x", isDone: true }] },
    { checklist: Array(51).fill({ label: "x" }) },
    { actionPlanId: "invalid" },
    { ownerId: ID },
    { recurrence: null },
    { status: "DONE" },
    { archived: false },
  ])
    assert.throws(() => readTaskCreate({ title: "x", ...change }));
});

test("task patches are versioned and never move, repeat or complete a task", () => {
  assert.deepEqual(
    readTaskPatch({
      version: 2,
      dueDate: null,
      estimateMinutes: null,
      checklist: [{ id: ID, label: "Kept" }, { label: "New" }],
    }),
    {
      version: 2,
      dueDate: null,
      estimateMinutes: null,
      checklist: [{ id: ID, label: "Kept" }, { label: "New" }],
    },
  );
  assert.deepEqual(
    readTaskPatch({ version: 1, archived: true, expectedFutureSessions: 2 }),
    { version: 1, archived: true, expectedFutureSessions: 2 },
  );
  for (const body of [
    { version: 1 },
    { title: "x" },
    { version: 0, title: "x" },
    { version: 1, archived: "true" },
    { version: 1, expectedFutureSessions: 0 },
    { version: 1, archived: false, expectedFutureSessions: 0 },
    { version: 1, actionPlanId: PLAN },
    { version: 1, recurrence: null },
    { version: 1, status: "DONE" },
    {
      version: 1,
      checklist: [
        { id: ID, label: "a" },
        { id: ID, label: "b" },
      ],
    },
  ])
    assert.throws(() => readTaskPatch(body));
});

test("task queries require an explicit parent and scope their cursor", () => {
  assert.deepEqual(readTaskQuery({ actionPlanId: "null" }), {
    actionPlanId: null,
    state: "active",
    limit: 25,
  });
  const cursor = encodeTaskCursor({
    actionPlanId: PLAN,
    state: "all",
    createdAt: "2026-12-26T12:00:00.000Z",
    id: ID,
  });
  assert.equal(
    readTaskQuery({ actionPlanId: PLAN, state: "all", cursor }).after.id,
    ID,
  );
  for (const query of [
    {},
    { actionPlanId: "" },
    { actionPlanId: "null", state: "all", cursor },
    { actionPlanId: PLAN, cursor },
    { actionPlanId: PLAN, cursor: "broken!" },
    { actionPlanId: PLAN, state: "DONE" },
    { actionPlanId: PLAN, limit: "101" },
    { actionPlanId: PLAN, ownerId: ID },
  ])
    assert.throws(() => readTaskQuery(query));
});
