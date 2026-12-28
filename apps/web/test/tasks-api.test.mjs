import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createTask,
  getTask,
  updateTask,
} from "../src/features/planning/tasks/tasks-api.ts";
import {
  getOccurrence,
  listOccurrences,
  markChecklistItem,
  updateOccurrence,
} from "../src/features/planning/tasks/occurrences-api.ts";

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
  recurrence: null,
  occurrence: {
    id: "occurrence-a",
    status: "TODO",
    plannedDate: null,
    dueDate: "2028-02-29",
    completedAt: null,
    version: 4,
    checklist: [{ id: "item-a", isDone: false }],
  },
  createdAt: "2026-12-26T12:00:00Z",
  updatedAt: "2026-12-26T12:00:00Z",
  version: 3,
};
const { occurrence, ...taskFields } = task;
const item = { ...occurrence, task: taskFields };

test("task client scopes lists, creates in its parent and versions edits", async (t) => {
  let response = { items: [item], nextCursor: "next" };
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json(response),
  );
  const last = () => fetch.mock.calls.at(-1).arguments;
  assert.deepEqual(await listOccurrences("plan-a", "active", "all", null), {
    items: [task],
    nextCursor: "next",
  });
  assert.equal(
    last()[0],
    "/api/v1/occurrences?actionPlanId=plan-a&state=active&status=all",
  );
  response = {
    items: [{ ...item, task: { ...taskFields, actionPlanId: null } }],
    nextCursor: null,
  };
  await listOccurrences(null, "archived", "DONE", "next");
  assert.equal(
    last()[0],
    "/api/v1/occurrences?actionPlanId=null&state=archived&status=DONE&cursor=next",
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

test("occurrence client versions states and marks by occurrence", async (t) => {
  let response = { ...item, futureSessions: 2, previous: null, next: null };
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json(response),
  );
  const last = () => {
    const [path, { method, body }] = fetch.mock.calls.at(-1).arguments;
    return [path, method, body && JSON.parse(body)];
  };
  assert.deepEqual(await getOccurrence(task), {
    ...task,
    futureSessions: 2,
    previous: null,
    next: null,
  });
  assert.equal(last()[0], "/api/v1/occurrences/occurrence-a");
  response = {
    ...item,
    status: "DONE",
    completedAt: "2026-12-26T13:00:00Z",
    version: 5,
  };
  const done = await updateOccurrence(task, {
    status: "DONE",
    expectedFutureSessions: 2,
  });
  assert.equal(done.occurrence.completedAt, "2026-12-26T13:00:00Z");
  assert.deepEqual(last(), [
    "/api/v1/occurrences/occurrence-a",
    "PATCH",
    { status: "DONE", expectedFutureSessions: 2, version: 4 },
  ]);
  response = { ...item, checklist: [{ id: "item-a", isDone: true }] };
  const marked = await markChecklistItem(task, "item-a", true);
  assert.equal(marked.occurrence.checklist[0].isDone, true);
  assert.deepEqual(last(), [
    "/api/v1/occurrences/occurrence-a/checklist/item-a",
    "PATCH",
    { version: 4, isDone: true },
  ]);
  response = { ...item, id: "occurrence-b" };
  await assert.rejects(getOccurrence(task));
  response = { ...item, futureSessions: 2, previous: null, next: { id: "b" } };
  await assert.rejects(getOccurrence(task));
  response = { ...item, id: "occurrence-b" };
  await assert.rejects(updateOccurrence(task, { status: "TODO" }));
  await assert.rejects(markChecklistItem(task, "item-a", true));
});

test("task client reads the rule of a series and refuses a malformed one", async (t) => {
  const recurrence = {
    frequency: "WEEKLY",
    interval: 2,
    weekdays: [1, 3],
    monthDay: null,
    startDate: "2027-01-11",
    endDate: null,
    timezone: "America/Sao_Paulo",
  };
  let response = { ...task, recurrence, occurrence: null };
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json(response),
  );
  const input = { title: "Study", recurrence };
  assert.deepEqual(await createTask("plan-a", input), response);
  assert.deepEqual(
    JSON.parse(fetch.mock.calls[0].arguments[1].body).recurrence,
    recurrence,
  );
  for (const change of [
    { frequency: "YEARLY" },
    { interval: 0 },
    { weekdays: [8] },
    { startDate: null },
    { endDate: "2027-02-30" },
    { timezone: null },
  ]) {
    response = { ...task, recurrence: { ...recurrence, ...change } };
    await assert.rejects(createTask("plan-a", input), JSON.stringify(change));
  }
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
    { occurrence: { ...task.occurrence, checklist: null } },
    {
      recurrence: null,
      occurrence: {
        ...task.occurrence,
        checklist: [{ id: "item-a", isDone: "true" }],
      },
    },
  ]) {
    fetch.mock.mockImplementation(async () =>
      Response.json({ ...task, ...change, futureSessions: 0 }),
    );
    await assert.rejects(getTask("plan-a", task.id));
  }
  for (const value of [
    task,
    { ...item, task: null },
    { ...item, task: { ...taskFields, actionPlanId: null } },
  ]) {
    fetch.mock.mockImplementation(async () =>
      Response.json({ items: [value], nextCursor: null }),
    );
    await assert.rejects(listOccurrences("plan-a", "active", "all", null));
  }
  fetch.mock.mockImplementation(async () =>
    Response.json({ items: [], nextCursor: "same" }),
  );
  await assert.rejects(listOccurrences("plan-a", "active", "all", "same"));
  fetch.mock.mockImplementation(async () =>
    Response.json({ ...task, id: "other", futureSessions: 0 }),
  );
  await assert.rejects(getTask("plan-a", task.id));
  await assert.rejects(updateTask(task, { title: "Edit" }));
  fetch.mock.mockImplementation(async () => Response.json(task));
  await assert.rejects(getTask("plan-a", task.id));
});
