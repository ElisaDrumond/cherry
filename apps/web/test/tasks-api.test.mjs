import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createTask,
  getTask,
  listTasks,
  updateTask,
} from "../src/features/planning/tasks/tasks-api.ts";

const task = {
  id: "task-a",
  actionPlanId: "plan-a",
  title: "Study",
  notes: null,
  dueDate: "2028-02-29",
  priority: "HIGH",
  estimateMinutes: 15,
  archivedAt: null,
  checklist: [{ id: "item-a", label: "Read", position: 0 }],
  occurrence: {
    id: "occurrence-a",
    status: "TODO",
    dueDate: "2028-02-29",
    completedAt: null,
    version: 1,
  },
  createdAt: "2026-12-26T12:00:00Z",
  updatedAt: "2026-12-26T12:00:00Z",
  version: 3,
};

test("task client scopes lists, creates in its parent and versions edits", async (t) => {
  let response = { items: [task], nextCursor: "next" };
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json(response),
  );
  const last = () => fetch.mock.calls.at(-1).arguments;
  assert.deepEqual(await listTasks("plan-a", "active", null), response);
  assert.equal(last()[0], "/api/v1/tasks?actionPlanId=plan-a&state=active");
  response = {
    items: [{ ...task, actionPlanId: null }],
    nextCursor: null,
  };
  await listTasks(null, "archived", "next");
  assert.equal(
    last()[0],
    "/api/v1/tasks?actionPlanId=null&state=archived&cursor=next",
  );
  response = { ...task, futureSessions: 2, ownerId: "ignored" };
  assert.deepEqual(await getTask("plan-a", task.id), {
    ...task,
    futureSessions: 2,
  });
  response = task;
  const fields = {
    title: "Study",
    notes: null,
    dueDate: null,
    priority: null,
    estimateMinutes: null,
    checklist: [{ label: "Read" }],
  };
  assert.deepEqual(await createTask("plan-a", fields), task);
  assert.equal(last()[1].method, "POST");
  assert.deepEqual(JSON.parse(last()[1].body), {
    ...fields,
    actionPlanId: "plan-a",
  });
  await updateTask(task, { archived: true, expectedFutureSessions: 2 });
  assert.equal(last()[0], "/api/v1/tasks/task-a");
  assert.deepEqual(JSON.parse(last()[1].body), {
    archived: true,
    expectedFutureSessions: 2,
    version: 3,
  });
});

test("task client rejects malformed or misplaced tasks", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch");
  for (const change of [
    { actionPlanId: null },
    { version: 0 },
    { dueDate: "2028-02" },
    { dueDate: "2027-02-29" },
    { estimateMinutes: 0 },
    { archivedAt: "invalid" },
    { checklist: null },
    { checklist: [{ id: "item-a", label: 1, position: 0 }] },
    { occurrence: undefined },
    { occurrence: { ...task.occurrence, status: "LATE" } },
    { occurrence: { ...task.occurrence, version: 0 } },
  ]) {
    fetch.mock.mockImplementation(async () =>
      Response.json({ items: [{ ...task, ...change }], nextCursor: null }),
    );
    await assert.rejects(listTasks("plan-a", "active", null));
  }
  fetch.mock.mockImplementation(async () =>
    Response.json({ items: [], nextCursor: "same" }),
  );
  await assert.rejects(listTasks("plan-a", "active", "same"));
  fetch.mock.mockImplementation(async () =>
    Response.json({ ...task, id: "other", futureSessions: 0 }),
  );
  await assert.rejects(getTask("plan-a", task.id));
  await assert.rejects(updateTask(task, { title: "Edit" }));
  fetch.mock.mockImplementation(async () => Response.json(task));
  await assert.rejects(getTask("plan-a", task.id));
});
