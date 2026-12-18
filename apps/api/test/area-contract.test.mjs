import assert from "node:assert/strict";
import { test } from "node:test";
import {
  encodeAreaCursor,
  readAreaCreate,
  readAreaDelete,
  readAreaMove,
  readAreaPatch,
  readAreaQuery,
} from "../dist/planning/areas/area-contract.js";

test("area input trims names, normalizes color, and rejects invalid fields", () => {
  assert.deepEqual(readAreaCreate({ name: " Estudos ", color: "#a88daf" }), {
    name: "Estudos",
    color: "#A88DAF",
  });
  assert.deepEqual(readAreaCreate({ name: "Pessoal" }), { name: "Pessoal" });
  for (const body of [
    null,
    { name: " " },
    { name: "a".repeat(121) },
    { name: "A", color: "red" },
    { name: "A", position: 0 },
    { name: "A", position: -1 },
    { name: "A", position: 2147483648 },
    { name: "A", ownerId: "forged" },
    { name: "A", archivedAt: null },
  ])
    assert.throws(() => readAreaCreate(body));
  assert.deepEqual(
    readAreaPatch({ version: 1, color: null, archived: false }),
    {
      version: 1,
      color: null,
      archived: false,
    },
  );
  for (const patch of [
    {},
    { version: 1 },
    { version: 0, archived: true },
    { version: 1, archived: "true" },
    { version: 1, name: null },
    { version: 1, position: 0 },
  ])
    assert.throws(() => readAreaPatch(patch));
});

test("area pagination validates cursor and preserves filter context", () => {
  assert.deepEqual(readAreaQuery({}), { state: "active", limit: 25 });
  const after = {
    state: "archived",
    position: 0,
    id: "f0040000-0000-4000-8000-000000000004",
  };
  const cursor = encodeAreaCursor(after);
  assert.deepEqual(readAreaQuery({ state: "archived", limit: "2", cursor }), {
    state: "archived",
    limit: 2,
    after,
  });
  for (const query of [
    { limit: "0" },
    { limit: "101" },
    { limit: ["1", "2"] },
    { state: "invalid" },
    { cursor },
    { cursor: "garbage" },
  ])
    assert.throws(() => readAreaQuery(query));
});

test("area moves require distinct IDs, placement and both versions", () => {
  const move = {
    id: "f0040000-0000-4000-8000-000000000004",
    targetId: "f0040000-0000-4000-8000-000000000005",
    version: 1,
    targetVersion: 2,
    placement: "before",
  };
  assert.deepEqual(readAreaMove(move), move);
  for (const invalid of [
    { ...move, targetId: move.id },
    { ...move, id: "invalid" },
    { ...move, version: 0 },
    { ...move, targetVersion: undefined },
    { ...move, placement: "somewhere" },
    { ...move, ownerId: move.id },
  ])
    assert.throws(() => readAreaMove(invalid));
});

test("area deletion requires an explicit positive version", () => {
  assert.equal(readAreaDelete({ version: 2 }), 2);
  for (const invalid of [
    null,
    {},
    { version: 0 },
    { version: "1" },
    { version: 1, ownerId: "forged" },
  ])
    assert.throws(() => readAreaDelete(invalid));
});
