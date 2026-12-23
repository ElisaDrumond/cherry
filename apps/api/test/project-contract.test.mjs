import assert from "node:assert/strict";
import { test } from "node:test";
import {
  encodeProjectCursor,
  formatCivilBoundary,
  projectId,
  readCivilBoundary,
  readProjectCreate,
  readProjectDelete,
  readProjectPatch,
  readProjectQuery,
  validatePeriod,
  validateNewStartDate,
} from "../dist/planning/projects/project-contract.js";

const ID = "f0040000-0000-4000-8000-000000000005";

test("civil boundaries round-trip exactly and respect month ranges", () => {
  for (const value of ["2027-03", "2028-02-29", "0001-01-01", "2027-12-31"]) {
    const parsed = readCivilBoundary(value);
    assert.equal(formatCivilBoundary(parsed.date, parsed.precision), value);
  }
  for (const value of [
    "2027-02-29",
    "2027-04-31",
    "2027-00",
    "2027-13",
    "0000-01",
    "2027-3",
    "2027-01-01T00:00:00Z",
    2027,
  ])
    assert.throws(() => readCivilBoundary(value));
  assert.doesNotThrow(() =>
    validatePeriod(
      readCivilBoundary("2027-03-29"),
      readCivilBoundary("2027-03"),
    ),
  );
  assert.throws(() =>
    validatePeriod(readCivilBoundary("2027-04"), readCivilBoundary("2027-03")),
  );
  assert.equal(readCivilBoundary(null), null);
});

test("project creation and patch reject forged ownership and invalid states", () => {
  const result = readProjectCreate({
    title: " Study ",
    areaId: null,
    priority: "HIGH",
    status: "PLANNED",
    color: "#a88daf",
  });
  assert.equal(result.title, "Study");
  assert.equal(result.color, "#A88DAF");
  assert.equal(result.areaId, null);
  for (const body of [
    null,
    { title: " " },
    { title: "X", ownerId: ID },
    { title: "X", priority: "urgent" },
    { title: "X", status: "ARCHIVED" },
    { title: "X", status: "PAUSED" },
    { title: "X", color: "red" },
    { title: "X", startDate: "2027-04", dueDate: "2027-03" },
  ])
    assert.throws(() => readProjectCreate(body));
  assert.deepEqual(
    readProjectPatch({ version: 1, areaId: null, color: null }),
    {
      version: 1,
      areaId: null,
      color: null,
    },
  );
  assert.deepEqual(
    readProjectPatch({
      version: 2,
      status: "ARCHIVED",
      expectedFutureSessions: 1,
    }),
    { version: 2, status: "ARCHIVED", expectedFutureSessions: 1 },
  );
  for (const body of [
    { version: 1 },
    { version: 0, title: "X" },
    { version: 1, priority: "urgent" },
    { version: 1, status: "ACTIVE", expectedFutureSessions: 0 },
    { version: 1, status: "ARCHIVED", expectedFutureSessions: -1 },
  ])
    assert.throws(() => readProjectPatch(body));
  assert.throws(() => projectId("invalid", true), { status: 404 });
  assert.throws(() => projectId("invalid"), { status: 400 });
});

test("project pagination binds cursor to status and area", () => {
  assert.deepEqual(readProjectQuery({}), {
    status: "current",
    area: "all",
    limit: 25,
  });
  const after = {
    id: ID,
    area: "none",
    status: "PLANNED",
    createdAt: "2027-03-01T00:00:00.000Z",
  };
  const cursor = encodeProjectCursor(after);
  assert.deepEqual(
    readProjectQuery({ area: "none", status: "PLANNED", limit: "2", cursor }),
    { area: "none", status: "PLANNED", limit: 2, after },
  );
  for (const query of [
    { status: "invalid" },
    { area: "invalid" },
    { limit: "0" },
    { limit: "101" },
    { status: "ACTIVE", area: "none", cursor },
    { status: "PLANNED", area: "all", cursor },
  ])
    assert.throws(() => readProjectQuery(query));
});

test("new start dates reject past days and months but preserve unchanged historical boundaries", () => {
  const timezone = "America/Sao_Paulo";
  const now = new Date("2027-01-01T01:00:00Z");
  const validate = (value, current = null) =>
    validateNewStartDate(
      readCivilBoundary(value),
      current && readCivilBoundary(current),
      timezone,
      now,
    );
  for (const value of ["2026-11", "2026-12-30"])
    assert.throws(() => validate(value), { status: 400 });
  for (const value of ["2026-12", "2026-12-31", "2027-01-01", null])
    assert.doesNotThrow(() => validate(value));
  assert.doesNotThrow(() => validate("2020-02-01", "2020-02-01"));
  assert.throws(() => validate("2020-02", "2020-02-01"), { status: 400 });
  assert.throws(
    () =>
      validateNewStartDate(readCivilBoundary("2026-12-31"), null, "UTC", now),
    { status: 400 },
  );
});

test("project deletion requires a version and explicit confirmation", () => {
  for (const confirmation of ["", "Study", " Study "]) {
    assert.deepEqual(readProjectDelete({ version: 1, confirmation }), {
      version: 1,
      confirmation,
    });
  }
  for (const body of [
    null,
    { version: 1 },
    { version: 0, confirmation: "" },
    { version: 1.5, confirmation: "" },
    { version: 1, confirmation: null },
    { version: 1, confirmation: "", ownerId: ID },
  ])
    assert.throws(() => readProjectDelete(body), { status: 400 });
});
