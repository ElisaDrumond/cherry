import assert from "node:assert/strict";
import { test } from "node:test";
import {
  listActionPlans,
  getActionPlan,
  createActionPlan,
  updateActionPlan,
  moveActionPlan,
  deleteActionPlan,
} from "../src/features/planning/action-plans/action-plans-api.ts";
import { AuthError } from "../src/shared/api/http.ts";

const plan = {
  id: "plan-a",
  projectId: "project-a",
  title: "Study",
  description: null,
  startDate: "2028-02",
  dueDate: "2028-02-29",
  status: "ACTIVE",
  position: 0,
  version: 3,
  createdAt: "2026-12-23T12:00:00Z",
  updatedAt: "2026-12-23T12:00:00Z",
};
const fields = {
  title: "Study",
  description: null,
  startDate: "2028-02",
  dueDate: "2028-02-29",
  status: "ACTIVE",
};
test("plan client preserves civil precision, pagination and versioned writes", async (t) => {
  const calls = [];
  let response = { items: [plan], nextCursor: "next-page" };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    assert.equal(options.credentials, "same-origin");
    assert.equal(options.cache, "no-store");
    return Response.json(response);
  });
  assert.deepEqual(
    await listActionPlans("project-a", "current", null),
    response,
  );
  assert.equal(
    calls.at(-1).url,
    "/api/v1/projects/project-a/plans?status=current",
  );
  response = { items: [], nextCursor: null };
  await listActionPlans("project-a", "ARCHIVED", "next-page");
  assert.match(calls.at(-1).url, /status=ARCHIVED&cursor=next-page$/);
  response = { ...plan, futureSessions: 2, ownerId: "not-client-authority" };
  assert.deepEqual(await getActionPlan("project-a", plan.id), {
    ...plan,
    futureSessions: 2,
  });
  response = plan;
  assert.deepEqual(await createActionPlan("project-a", fields), plan);
  assert.equal(calls.at(-1).options.method, "POST");
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), fields);
  await updateActionPlan(plan, {
    status: "ARCHIVED",
    expectedFutureSessions: 2,
  });
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), {
    status: "ARCHIVED",
    expectedFutureSessions: 2,
    version: 3,
  });
  response = { reordered: true };
  await moveActionPlan(plan, { ...plan, id: "plan-b", version: 7 }, "after");
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), {
    id: "plan-a",
    version: 3,
    targetId: "plan-b",
    targetVersion: 7,
    placement: "after",
  });
  const count = calls.length;
  await assert.rejects(
    moveActionPlan(plan, { ...plan, projectId: "foreign", id: "b" }, "before"),
  );
  await assert.rejects(moveActionPlan(plan, plan, "before"));
  assert.equal(calls.length, count);
});

test("plan deletion sends its version and requires confirmation from the API", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/api/v1/plans/plan-a?version=3");
    assert.equal(options.method, "DELETE");
    assert.equal(options.body, undefined);
    return Response.json({ deleted: true });
  });
  await deleteActionPlan(plan);
  assert.equal(fetch.mock.callCount(), 1);
  for (const value of [null, {}, { deleted: false }, { deleted: "true" }]) {
    fetch.mock.mockImplementation(async () => Response.json(value));
    await assert.rejects(deleteActionPlan(plan));
  }
  for (const [body, code] of [
    [null, null],
    ["not json", null],
    [JSON.stringify({ message: "Conflict" }), null],
    [JSON.stringify({ message: "PLAN_HAS_TASKS" }), "PLAN_HAS_TASKS"],
  ]) {
    fetch.mock.mockImplementation(
      async () => new Response(body, { status: 409 }),
    );
    await assert.rejects(
      deleteActionPlan(plan),
      (error) =>
        error instanceof AuthError &&
        error.status === 409 &&
        error.code === code,
    );
  }
});

test("plan client rejects malformed or misplaced records and preserves authentication errors", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch");
  for (const change of [
    { version: 0 },
    { position: -1 },
    { position: 1.5 },
    { status: "IN_PROGRESS" },
    { dueDate: "2027-02-29" },
    { startDate: "2027-13" },
    { startDate: "0000-01" },
    { description: 42 },
    { projectId: "other" },
    { createdAt: "invalid" },
  ]) {
    fetch.mock.mockImplementation(async () =>
      Response.json({ items: [{ ...plan, ...change }], nextCursor: null }),
    );
    await assert.rejects(listActionPlans("project-a", "current", null));
  }
  for (const value of [
    null,
    {},
    { items: [plan, plan], nextCursor: null },
    { items: [], nextCursor: 42 },
    { items: [], nextCursor: "same" },
  ]) {
    fetch.mock.mockImplementation(async () => Response.json(value));
    await assert.rejects(listActionPlans("project-a", "current", "same"));
  }
  for (const futureSessions of [undefined, null, -1, 0.5, "1"]) {
    fetch.mock.mockImplementation(async () =>
      Response.json({ ...plan, futureSessions }),
    );
    await assert.rejects(getActionPlan("project-a", plan.id));
  }
  fetch.mock.mockImplementation(async () =>
    Response.json({ ...plan, id: "different", futureSessions: 0 }),
  );
  await assert.rejects(getActionPlan("project-a", plan.id));
  await assert.rejects(updateActionPlan(plan, { title: "Edit" }));
  fetch.mock.mockImplementation(async () =>
    Response.json({ reordered: false }),
  );
  await assert.rejects(
    moveActionPlan(plan, { ...plan, id: "plan-b" }, "before"),
  );
  for (const status of [401, 403, 404, 409, 503]) {
    fetch.mock.mockImplementation(async () => new Response(null, { status }));
    await assert.rejects(
      getActionPlan("project-a", plan.id),
      (error) => error instanceof AuthError && error.status === status,
    );
  }
});
