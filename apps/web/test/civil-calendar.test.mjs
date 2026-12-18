import assert from "node:assert/strict";
import { test } from "node:test";
import {
  calendarDays,
  civilMonth,
  initialCalendarMonth,
  shiftCalendarMonth,
} from "../src/features/planning/projects/civil-calendar.ts";

test("civil calendar uses the stored month or local current month", () => {
  assert.deepEqual(initialCalendarMonth("2027-03-21"), {
    year: 2027,
    month: 3,
  });
  assert.deepEqual(initialCalendarMonth(null, new Date(2026, 11, 18)), {
    year: 2026,
    month: 12,
  });
  assert.equal(civilMonth({ year: 1, month: 2 }), "0001-02");
});

test("calendar navigation crosses years and respects civil limits", () => {
  assert.deepEqual(shiftCalendarMonth({ year: 2026, month: 12 }, 1), {
    year: 2027,
    month: 1,
  });
  assert.deepEqual(shiftCalendarMonth({ year: 2027, month: 1 }, -1), {
    year: 2026,
    month: 12,
  });
  assert.deepEqual(shiftCalendarMonth({ year: 1, month: 1 }, -1), {
    year: 1,
    month: 1,
  });
  assert.deepEqual(shiftCalendarMonth({ year: 9999, month: 12 }, 1), {
    year: 9999,
    month: 12,
  });
});

test("calendar days are aligned and respect leap years including century rules", () => {
  assert.deepEqual(calendarDays({ year: 2027, month: 3 }).slice(0, 4), [
    null,
    1,
    2,
    3,
  ]);
  for (const [year, count] of [
    [2024, 29],
    [2027, 28],
    [1900, 28],
    [2000, 29],
    [1, 28],
  ]) {
    assert.equal(
      calendarDays({ year, month: 2 }).filter(Boolean).length,
      count,
    );
  }
  assert.equal(calendarDays({ year: 9999, month: 12 }).at(-1), 31);
});
