import assert from "node:assert/strict";
import { test } from "node:test";
import { readRecurrence } from "../dist/planning/recurrence/recurrence-contract.js";
import {
  missingDates,
  nextDate,
} from "../dist/planning/recurrence/recurrence-dates.js";
import {
  readTaskCreate,
  readTaskPatch,
} from "../dist/planning/tasks/task-contract.js";

const day = (value) => new Date(`${value}T00:00:00.000Z`);
const text = (date) => date?.toISOString().slice(0, 10) ?? null;
const rule = (fields) => ({
  frequency: "DAILY",
  interval: 1,
  weekdays: [],
  monthDay: null,
  endDate: null,
  generatedThrough: null,
  ...fields,
  startDate: day(fields.startDate),
  ...(fields.endDate ? { endDate: day(fields.endDate) } : {}),
  ...(fields.generatedThrough
    ? { generatedThrough: day(fields.generatedThrough) }
    : {}),
});
function series(fields, count) {
  const pattern = rule(fields);
  const dates = [];
  let date = nextDate(pattern, new Date(pattern.startDate - 86400000));
  while (date && dates.length < count) {
    dates.push(text(date));
    date = nextDate(pattern, date);
  }
  return dates;
}

test("daily and weekly series follow their interval and calendar week", () => {
  assert.deepEqual(series({ startDate: "2027-02-27", interval: 2 }, 3), [
    "2027-02-27",
    "2027-03-01",
    "2027-03-03",
  ]);
  const weekly = { frequency: "WEEKLY", weekdays: [1, 3, 7] };
  // Starts on a Wednesday: the Monday of that week is already past.
  assert.deepEqual(
    series({ ...weekly, startDate: "2027-01-13", interval: 2 }, 5),
    ["2027-01-13", "2027-01-17", "2027-01-25", "2027-01-27", "2027-01-31"],
  );
  assert.deepEqual(
    series({ frequency: "WEEKLY", weekdays: [1], startDate: "2026-12-29" }, 2),
    ["2027-01-04", "2027-01-11"],
  );
});

test("T-05: a month without the chosen day is skipped", () => {
  const monthly = { frequency: "MONTHLY", startDate: "2027-01-31" };
  assert.deepEqual(series({ ...monthly, monthDay: 31 }, 5), [
    "2027-01-31",
    "2027-03-31",
    "2027-05-31",
    "2027-07-31",
    "2027-08-31",
  ]);
  // Skipping keeps the count of months from the start.
  assert.deepEqual(series({ ...monthly, monthDay: 31, interval: 3 }, 3), [
    "2027-01-31",
    "2027-07-31",
    "2027-10-31",
  ]);
  assert.deepEqual(
    series(
      {
        frequency: "MONTHLY",
        monthDay: 29,
        interval: 12,
        startDate: "2027-02-01",
      },
      2,
    ),
    ["2028-02-29", "2032-02-29"],
  );
  assert.deepEqual(
    series(
      {
        frequency: "MONTHLY",
        monthDay: 30,
        interval: 12,
        startDate: "2027-02-01",
      },
      1,
    ),
    [],
  );
});

test("the end date is inclusive and limits the horizon", () => {
  const fields = { startDate: "2027-01-10", endDate: "2027-01-12" };
  assert.deepEqual(series(fields, 10), [
    "2027-01-10",
    "2027-01-11",
    "2027-01-12",
  ]);
  const missing = missingDates(rule(fields), day("2027-01-10"), 400);
  assert.equal(missing.dates.length, 3);
  assert.equal(text(missing.through), "2027-01-12");
  assert.equal(
    missingDates(
      rule({ ...fields, generatedThrough: "2027-01-12" }),
      day("2027-06-01"),
      400,
    ),
    null,
  );
});

test("the horizon has 90 days and always reaches the next date", () => {
  const daily = missingDates(
    rule({ startDate: "2027-01-01" }),
    day("2027-01-01"),
    400,
  );
  assert.equal(daily.dates.length, 91);
  assert.equal(text(daily.dates.at(-1)), "2027-04-01");
  const half = {
    frequency: "MONTHLY",
    monthDay: 1,
    interval: 6,
    startDate: "2027-01-01",
  };
  const first = missingDates(rule(half), day("2027-01-01"), 400);
  assert.deepEqual(first.dates.map(text), ["2027-01-01", "2027-07-01"]);
  assert.equal(
    missingDates(
      rule({ ...half, generatedThrough: "2027-07-01" }),
      day("2027-01-02"),
      400,
    ),
    null,
  );
  assert.deepEqual(
    missingDates(
      rule({ ...half, generatedThrough: "2027-07-01" }),
      day("2027-07-01"),
      400,
    ).dates.map(text),
    ["2028-01-01"],
  );
});

test("a long absence is recovered in bounded steps without gaps or repeats", () => {
  let generatedThrough = "2027-01-01";
  const seen = [];
  let steps = 0;
  for (;;) {
    const missing = missingDates(
      rule({ startDate: "2027-01-01", generatedThrough }),
      day("2029-01-01"),
      400,
    );
    if (!missing) break;
    assert.ok(missing.dates.length <= 400);
    seen.push(...missing.dates.map(text));
    generatedThrough = text(missing.through);
    steps++;
  }
  assert.equal(steps, 3);
  assert.equal(seen[0], "2027-01-02");
  assert.equal(seen.at(-1), "2029-04-01");
  assert.equal(new Set(seen).size, seen.length);
  assert.equal(seen.length, 731 + 90);
});

const valid = {
  frequency: "WEEKLY",
  interval: 1,
  weekdays: [3, 1],
  startDate: "2027-01-11",
  timezone: "America/Sao_Paulo",
};
const NOON = new Date("2027-01-11T12:00:00Z");

test("a rule keeps its time zone and refuses incoherent fields", () => {
  const read = readRecurrence(valid, NOON);
  assert.deepEqual(read.weekdays, [1, 3]);
  assert.equal(read.timezone, "America/Sao_Paulo");
  assert.equal(read.endDate, null);
  for (const change of [
    { frequency: "YEARLY" },
    { frequency: "DAILY" },
    { monthDay: 1 },
    { weekdays: [] },
    { weekdays: [0] },
    { weekdays: [8] },
    { weekdays: [1, 1] },
    { interval: 0 },
    { interval: 366 },
    { interval: 1.5 },
    { startDate: "2027-01" },
    { startDate: null },
    { startDate: "2027-01-10" },
    { endDate: "2027-01-10" },
    { endDate: "2027-02-30" },
    { timezone: undefined },
    { timezone: "-03:00" },
    { timezone: "Mars/Base" },
    { ownerId: "x" },
  ])
    assert.throws(
      () => readRecurrence({ ...valid, ...change }, NOON),
      JSON.stringify(change),
    );
  assert.throws(
    () =>
      readRecurrence({ ...valid, endDate: "2027-01-11", weekdays: [5] }, NOON),
    /RECURRENCE_WITHOUT_DATES/,
  );
});

test("T-07: today is the civil day of the rule, across zones and clock changes", () => {
  const daily = (startDate, timezone) => ({
    frequency: "DAILY",
    startDate,
    timezone,
  });
  // 23:30 in São Paulo is already the next day in UTC and Tokyo.
  const late = new Date("2027-01-12T02:30:00Z");
  readRecurrence(daily("2027-01-11", "America/Sao_Paulo"), late);
  assert.throws(() => readRecurrence(daily("2027-01-11", "UTC"), late));
  assert.throws(() => readRecurrence(daily("2027-01-11", "Asia/Tokyo"), late));
  // Around both clock changes of New York no day is lost or repeated.
  for (const startDate of ["2027-03-13", "2027-11-06"]) {
    const dates = series({ startDate }, 4);
    assert.equal(new Set(dates).size, 4);
    assert.equal(
      day(dates[3]).getTime() - day(dates[0]).getTime(),
      3 * 86400000,
    );
  }
  readRecurrence(
    daily("2027-11-07", "America/New_York"),
    new Date("2027-11-08T04:30:00Z"),
  );
  assert.throws(() =>
    readRecurrence(
      daily("2027-11-07", "America/New_York"),
      new Date("2027-11-08T05:30:00Z"),
    ),
  );
});

test("a series is defined on creation and replaces the single due date", () => {
  const create = readTaskCreate({ title: "Study", recurrence: valid }, NOON);
  assert.equal(create.recurrence.frequency, "WEEKLY");
  assert.equal("recurrence" in readTaskCreate({ title: "Study" }), false);
  assert.throws(() =>
    readTaskCreate(
      { title: "Study", recurrence: valid, dueDate: "2027-01-12" },
      NOON,
    ),
  );
  assert.throws(() => readTaskPatch({ version: 1, recurrence: valid }));
});
