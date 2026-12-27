import assert from "node:assert/strict";
import { test } from "node:test";
import { groupActiveProjects } from "../src/features/planning/project-tree.ts";

const area = (id, archivedAt = null) => ({
  id,
  name: `Área ${id}`,
  color: "#819783",
  archivedAt,
});
const project = (id, areaId, status = "ACTIVE") => ({ id, areaId, status });
const summary = (groups) =>
  groups.map(({ name, projects }) => [name, projects.map(({ id }) => id)]);

test("keeps area order, hides projects that are not active", () => {
  const groups = groupActiveProjects(
    [
      project("1", "b"),
      project("2", "a", "PLANNED"),
      project("3", "a"),
      project("4", "b", "PAUSED"),
      project("5", "a"),
    ],
    [area("a"), area("b"), area("c")],
  );
  assert.deepEqual(summary(groups), [
    ["Área a", ["3", "5"]],
    ["Área b", ["1"]],
    ["Área c", []],
  ]);
  assert.equal(groups[0].color, "#819783");
});

test("an archived area appears only when it has an active project", () => {
  const archived = "2026-12-01T00:00:00.000Z";
  const groups = groupActiveProjects(
    [project("1", "a"), project("2", "b", "COMPLETED")],
    [area("a", archived), area("b", archived)],
  );
  assert.deepEqual(summary(groups), [["Área a", ["1"]]]);
});

test("projects without area come last, under 'Sem área'", () => {
  const groups = groupActiveProjects(
    [project("1", null), project("2", "a")],
    [area("a")],
  );
  assert.deepEqual(summary(groups), [
    ["Área a", ["2"]],
    ["Sem área", ["1"]],
  ]);
  assert.deepEqual(
    summary(groupActiveProjects([project("2", "a")], [area("a")])),
    [["Área a", ["2"]]],
  );
});
