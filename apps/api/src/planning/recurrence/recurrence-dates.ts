import type { RecurrenceFrequency } from "../../generated/prisma/enums";

export type RecurrencePattern = {
  frequency: RecurrenceFrequency;
  interval: number;
  weekdays: number[];
  monthDay: number | null;
  startDate: Date;
  endDate: Date | null;
};

export const HORIZON_DAYS = 90;
const DAY = 86400000;
const MAX_DATE = Date.UTC(9999, 11, 31);
// Enough to reach a leap year across a century or to prove that a day of the
// month never exists in the months of the rule.
const MAX_MONTH_STEPS = 100;

// Civil days are UTC midnights: adding days never meets a clock change.
export function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * DAY);
}

function alignUp(value: number, step: number) {
  return Math.ceil(value / step) * step;
}

function nextDaily(start: number, from: number, interval: number) {
  return start + alignUp((from - start) / DAY, interval) * DAY;
}

// Weeks start on Monday and are counted from the week of the start date.
function nextWeekly(
  start: number,
  from: number,
  { interval, weekdays }: RecurrencePattern,
) {
  const week = 7 * DAY;
  const anchor = start - ((new Date(start).getUTCDay() + 6) % 7) * DAY;
  let index = alignUp(Math.floor((from - anchor) / week), interval);
  for (let attempt = 0; attempt < 2; attempt++, index += interval)
    for (const weekday of weekdays) {
      const date = anchor + index * week + (weekday - 1) * DAY;
      if (date >= from) return date;
    }
  return null;
}

// A month without the chosen day is skipped, never moved to another day.
function nextMonthly(
  start: number,
  from: number,
  { interval, monthDay }: RecurrencePattern,
) {
  if (monthDay === null) return null;
  const month = (time: number) => {
    const date = new Date(time);
    return date.getUTCFullYear() * 12 + date.getUTCMonth();
  };
  const anchor = month(start);
  let offset = alignUp(month(from) - anchor, interval);
  for (let step = 0; step < MAX_MONTH_STEPS; step++, offset += interval) {
    const index = anchor + offset;
    const date = Date.UTC(Math.floor(index / 12), index % 12, monthDay);
    if (date >= from && month(date) === index) return date;
  }
  return null;
}

/** The first date of the series after a given day, in constant time. */
export function nextDate(rule: RecurrencePattern, after: Date): Date | null {
  const start = rule.startDate.getTime();
  const from = Math.max(start, after.getTime() + DAY);
  const date =
    rule.frequency === "DAILY"
      ? nextDaily(start, from, rule.interval)
      : rule.frequency === "WEEKLY"
        ? nextWeekly(start, from, rule)
        : nextMonthly(start, from, rule);
  const last = rule.endDate?.getTime() ?? MAX_DATE;
  return date === null || date > last ? null : new Date(date);
}

/**
 * Dates still missing from a series: up to the horizon and always including the
 * next one after today, never past the end date. `through` is the last day
 * covered, so an interrupted recovery continues where it stopped.
 */
export function missingDates(
  rule: RecurrencePattern & { generatedThrough: Date | null },
  today: Date,
  limit: number,
): { dates: Date[]; through: Date } | null {
  const upcoming = nextDate(rule, today)?.getTime() ?? 0;
  const target = Math.min(
    Math.max(addDays(today, HORIZON_DAYS).getTime(), upcoming),
    rule.endDate?.getTime() ?? MAX_DATE,
  );
  const covered = rule.generatedThrough ?? addDays(rule.startDate, -1);
  if (limit < 1 || covered.getTime() >= target) return null;
  const dates: Date[] = [];
  let date = nextDate(rule, covered);
  while (date && date.getTime() <= target) {
    if (dates.length === limit)
      return { dates, through: dates.at(-1) ?? covered };
    dates.push(date);
    date = nextDate(rule, date);
  }
  return { dates, through: new Date(target) };
}
