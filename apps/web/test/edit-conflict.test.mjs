import assert from "node:assert/strict";
import test from "node:test";
import { AuthError } from "../src/shared/api/http.ts";
import {
  changedFields,
  mergeOntoLatest,
  resolveConflict,
} from "../src/features/planning/edit-conflict.ts";

test("only the fields I changed replace the latest values", () => {
  assert.deepEqual(
    mergeOntoLatest(
      { title: "A", dueDate: null },
      { title: "B", dueDate: null },
      { title: "A", dueDate: "2027-03" },
    ),
    { title: "B", dueDate: "2027-03" },
  );
});

test("fields are compared by value, checklist included", () => {
  const initial = { title: "A", checklist: [{ id: "1", label: "x" }] };
  assert.deepEqual(
    changedFields(initial, JSON.parse(JSON.stringify(initial))),
    [],
  );
  assert.deepEqual(
    changedFields(initial, { title: "A", checklist: [{ label: "x" }] }),
    ["checklist"],
  );
});

test("a field that only one side sends still counts as changed", () => {
  assert.deepEqual(
    changedFields({ title: "A" }, { title: "A", priority: "LOW" }),
    ["priority"],
  );
});

test("the cause of a refused save is told apart", async () => {
  const record = { version: 1 };
  const latest = async () => ({ version: 2 });
  const refused = new AuthError(409);
  assert.deepEqual(await resolveConflict(refused, record, latest), {
    kind: "conflict",
    latest: { version: 2 },
  });
  // Same version: something else refused it, such as an archived area.
  for (const status of [404, 409])
    assert.deepEqual(
      await resolveConflict(new AuthError(status), record, async () => record),
      { kind: "failed" },
    );
  assert.deepEqual(
    await resolveConflict(new AuthError(404), record, async () => {
      throw new AuthError(404);
    }),
    { kind: "gone" },
  );
  assert.deepEqual(
    await resolveConflict(refused, record, async () => {
      throw new TypeError("offline");
    }),
    { kind: "failed" },
  );
  let asked = false;
  assert.deepEqual(
    await resolveConflict(new AuthError(400), record, async () => {
      asked = true;
      return record;
    }),
    { kind: "failed" },
  );
  assert.equal(asked, false);
});
