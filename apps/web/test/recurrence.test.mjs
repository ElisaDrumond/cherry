import assert from "node:assert/strict";
import { test } from "node:test";
import {
  NO_RECURRENCE,
  readDraft,
  recurrenceLabel,
  recurrencePeriod,
} from "../src/features/planning/tasks/recurrence.ts";

const TODAY = "2027-01-31";
const read = (draft) =>
  readDraft({ ...NO_RECURRENCE, ...draft }, TODAY, "America/Sao_Paulo");
const common = {
  interval: 1,
  startDate: TODAY,
  endDate: null,
  timezone: "America/Sao_Paulo",
};

test("a draft follows its start date until the person chooses", () => {
  assert.equal(read({}), null);
  assert.deepEqual(read({ frequency: "DAILY" }), {
    ...common,
    frequency: "DAILY",
  });
  // 31 January 2027 is a Sunday.
  assert.deepEqual(read({ frequency: "WEEKLY" }).weekdays, [7]);
  assert.equal(read({ frequency: "MONTHLY" }).monthDay, 31);
  assert.deepEqual(
    read({ frequency: "WEEKLY", start: "2027-02-01" }).weekdays,
    [1],
  );
  assert.equal(
    read({ frequency: "MONTHLY", start: "2027-02-01", monthDay: "15" })
      .monthDay,
    15,
  );
});

test("an incomplete draft is not a rule", () => {
  for (const draft of [
    { frequency: "DAILY", interval: "" },
    { frequency: "DAILY", interval: "0" },
    { frequency: "DAILY", interval: "1.5" },
    { frequency: "DAILY", interval: "366" },
    { frequency: "WEEKLY", weekdays: [] },
    { frequency: "MONTHLY", monthDay: "32" },
    { frequency: "DAILY", end: "2027-01-30" },
  ])
    assert.equal(read(draft), null, JSON.stringify(draft));
});

test("rules are described in plain words", () => {
  const label = (frequency, interval, fields = {}) =>
    recurrenceLabel({ frequency, interval, ...fields });
  assert.equal(label("DAILY", 1), "Todo dia");
  assert.equal(label("DAILY", 3), "A cada 3 dias");
  assert.equal(
    label("WEEKLY", 1, { weekdays: [1, 6] }),
    "Toda semana: seg, sáb",
  );
  assert.equal(label("MONTHLY", 2, { monthDay: 31 }), "A cada 2 meses, dia 31");
  assert.equal(
    recurrencePeriod({ startDate: "2027-01-31", endDate: null }),
    "Desde 31 jan 2027, sem término",
  );
});
