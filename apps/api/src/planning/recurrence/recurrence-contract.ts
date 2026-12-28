import { BadRequestException } from "@nestjs/common";
import { RecurrenceFrequency } from "../../generated/prisma/enums";
import {
  civilToday,
  formatCivilBoundary,
  readCivilBoundary,
} from "../projects/project-contract";
import { integer, record } from "../tasks/task-contract";
import { addDays, nextDate } from "./recurrence-dates";
import type { RecurrencePattern } from "./recurrence-dates";

export type RecurrenceInput = RecurrencePattern & { timezone: string };

const MAX_INTERVAL = 365;

// An IANA name keeps its own clock changes; a fixed offset would not.
function readTimezone(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length > 64 ||
    !/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(value)
  )
    throw new BadRequestException();
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: value });
  } catch {
    throw new BadRequestException();
  }
  return value;
}

function readDay(value: unknown): Date {
  const boundary = readCivilBoundary(value);
  if (boundary?.precision !== "DAY") throw new BadRequestException();
  return boundary.date;
}

function upTo(value: unknown, max: number): number {
  const number = integer(value, 1);
  if (number > max) throw new BadRequestException();
  return number;
}

function readWeekdays(value: unknown): number[] {
  if (!Array.isArray(value) || value.length === 0)
    throw new BadRequestException();
  const days = value.map((day: unknown) => upTo(day, 7));
  if (new Set(days).size !== days.length) throw new BadRequestException();
  return days.sort((a, b) => a - b);
}

export function readRecurrence(
  body: unknown,
  now = new Date(),
): RecurrenceInput {
  const data = record(body, [
    "frequency",
    "interval",
    "weekdays",
    "monthDay",
    "startDate",
    "endDate",
    "timezone",
  ]);
  const frequency = Object.values(RecurrenceFrequency).find(
    (item) => item === data.frequency,
  );
  // Fields of another frequency are refused, not silently dropped.
  if (
    !frequency ||
    Object.hasOwn(data, "weekdays") !== (frequency === "WEEKLY") ||
    Object.hasOwn(data, "monthDay") !== (frequency === "MONTHLY")
  )
    throw new BadRequestException();
  const rule: RecurrenceInput = {
    frequency,
    interval:
      data.interval === undefined ? 1 : upTo(data.interval, MAX_INTERVAL),
    weekdays: frequency === "WEEKLY" ? readWeekdays(data.weekdays) : [],
    monthDay: frequency === "MONTHLY" ? upTo(data.monthDay, 31) : null,
    startDate: readDay(data.startDate),
    endDate:
      data.endDate === undefined || data.endDate === null
        ? null
        : readDay(data.endDate),
    timezone: readTimezone(data.timezone),
  };
  const start = formatCivilBoundary(rule.startDate, "DAY");
  if (
    !start ||
    start < civilToday(rule.timezone, now) ||
    (rule.endDate && rule.endDate < rule.startDate)
  )
    throw new BadRequestException();
  if (!nextDate(rule, addDays(rule.startDate, -1)))
    throw new BadRequestException("RECURRENCE_WITHOUT_DATES");
  return rule;
}
