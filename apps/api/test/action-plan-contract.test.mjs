import assert from "node:assert/strict";
import { test } from "node:test";
import {
  readActionPlanCreate,
  readActionPlanPatch,
  readActionPlanMove,
  readActionPlanQuery,
  encodeActionPlanCursor,
  actionPlanId,
} from "../dist/planning/action-plans/action-plan-contract.js";
import { formatCivilBoundary } from "../dist/planning/projects/project-contract.js";

const PROJECT = "f0040000-0000-4000-8000-000000000005";
const ID = "f0040000-0000-4000-8000-000000000006";
const TARGET = "f0040000-0000-4000-8000-000000000007";

test("action plans validate explicit states, optional fields and civil periods", () => {
  const plan = readActionPlanCreate({
    title: "  Study  ",
    description: " ",
    startDate: "2028-02",
    dueDate: "2028-02-29",
    status: "PLANNED",
  });
  assert.equal(plan.title, "Study");
  assert.equal(plan.description, null);
  assert.equal(
    formatCivilBoundary(plan.startDate.date, plan.startDate.precision),
    "2028-02",
  );
  assert.equal(
    formatCivilBoundary(plan.dueDate.date, plan.dueDate.precision),
    "2028-02-29",
  );
  assert.deepEqual(readActionPlanCreate({ title: "Minimal" }), {
    title: "Minimal",
  });
  assert.deepEqual(readActionPlanPatch({ version: 1, startDate: null }), {
    version: 1,
    startDate: null,
  });
  for (const status of ["PLANNED", "ACTIVE", "PAUSED", "COMPLETED", "ARCHIVED"])
    assert.equal(readActionPlanPatch({ version: 1, status }).status, status);
  for (const body of [
    null,
    [],
    {},
    { title: " " },
    { title: "x".repeat(121) },
    { title: "x", ownerId: ID },
    { title: "x", projectId: PROJECT },
    { title: "x", position: 0 },
    { title: "x", priority: "HIGH" },
    { title: "x", color: "#FFFFFF" },
    { title: "x", status: "ARCHIVED" },
    { title: "x", startDate: "2027-02-29" },
    { title: "x", startDate: "2028-03", dueDate: "2028-02" },
    { title: "x", description: 42 },
  ])
    assert.throws(() => readActionPlanCreate(body));
  for (const body of [
    { version: 1 },
    { version: 0, title: "x" },
    { version: 1, expectedFutureSessions: 0, status: "ACTIVE" },
    { version: 1, projectId: PROJECT },
  ])
    assert.throws(() => readActionPlanPatch(body));
  assert.equal(
    readActionPlanPatch({
      version: 1,
      status: "ARCHIVED",
      expectedFutureSessions: 2,
    }).expectedFutureSessions,
    2,
  );
});

test("plan cursors are scoped to parent and status; order uses distinct versioned references", () => {
  assert.deepEqual(readActionPlanQuery({}, PROJECT), {
    status: "current",
    limit: 25,
  });
  const cursor = encodeActionPlanCursor({
    projectId: PROJECT,
    status: "all",
    position: 3,
    id: ID,
  });
  assert.equal(
    readActionPlanQuery({ status: "all", cursor }, PROJECT).after.position,
    3,
  );
  assert.throws(() => readActionPlanQuery({ cursor }, PROJECT));
  assert.throws(() => readActionPlanQuery({ status: "all", cursor }, TARGET));
  for (const query of [
    { limit: "0" },
    { limit: "101" },
    { cursor: "broken!" },
    { cursor: "bnVsbA" },
    { ownerId: ID },
    { status: "IN_PROGRESS" },
  ])
    assert.throws(() => readActionPlanQuery(query, PROJECT));
  assert.deepEqual(
    readActionPlanMove({
      id: ID,
      version: 2,
      targetId: TARGET,
      targetVersion: 3,
      placement: "before",
    }),
    {
      id: ID,
      version: 2,
      targetId: TARGET,
      targetVersion: 3,
      placement: "before",
    },
  );
  for (const change of [
    { targetId: ID },
    { targetVersion: 0 },
    { placement: "inside" },
    { position: 4 },
  ])
    assert.throws(() =>
      readActionPlanMove({
        id: ID,
        version: 2,
        targetId: TARGET,
        targetVersion: 3,
        placement: "before",
        ...change,
      }),
    );
  assert.throws(() => actionPlanId("invalid"));
});
