import { formatShortDate } from "../projects/projects-api.ts";

export type RecurrenceFrequency = "DAILY" | "WEEKLY" | "MONTHLY";
export type Recurrence = {
  frequency: RecurrenceFrequency;
  interval: number;
  weekdays: number[];
  monthDay: number | null;
  startDate: string;
  endDate: string | null;
  timezone: string;
};

// The API refuses the fields of another frequency.
export type RecurrenceInput = Omit<Recurrence, "weekdays" | "monthDay"> & {
  weekdays?: number[];
  monthDay?: number;
};

export const MAX_INTERVAL = 365;
/** ISO order: 1 is Monday and 7 is Sunday. */
export const WEEKDAYS = [
  { value: 1, short: "seg", label: "Segunda" },
  { value: 2, short: "ter", label: "Terça" },
  { value: 3, short: "qua", label: "Quarta" },
  { value: 4, short: "qui", label: "Quinta" },
  { value: 5, short: "sex", label: "Sexta" },
  { value: 6, short: "sáb", label: "Sábado" },
  { value: 7, short: "dom", label: "Domingo" },
] as const;

const EVERY: Record<RecurrenceFrequency, [one: string, many: string]> = {
  DAILY: ["Todo dia", "dias"],
  WEEKLY: ["Toda semana", "semanas"],
  MONTHLY: ["Todo mês", "meses"],
};

export function isoWeekday(day: string) {
  return new Date(`${day}T00:00:00Z`).getUTCDay() || 7;
}

/** The zone of this device; the rule keeps it from then on. */
export function deviceTimezone(fallback: string) {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || fallback;
}

export function recurrenceLabel(
  rule: Pick<RecurrenceInput, "frequency" | "interval"> & {
    weekdays?: number[];
    monthDay?: number | null;
  },
) {
  const [one, many] = EVERY[rule.frequency];
  const every = rule.interval === 1 ? one : `A cada ${rule.interval} ${many}`;
  if (rule.frequency === "WEEKLY")
    return `${every}: ${WEEKDAYS.filter(({ value }) =>
      rule.weekdays?.includes(value),
    )
      .map(({ short }) => short)
      .join(", ")}`;
  return rule.frequency === "MONTHLY"
    ? `${every}, dia ${rule.monthDay}`
    : every;
}

export function recurrencePeriod({
  startDate,
  endDate,
}: Pick<Recurrence, "startDate" | "endDate">) {
  const start = formatShortDate(startDate);
  return endDate
    ? `De ${start} até ${formatShortDate(endDate)}`
    : `Desde ${start}, sem término`;
}

export type RecurrenceDraft = {
  frequency: "NONE" | RecurrenceFrequency;
  interval: string;
  /** Null follows the start date until the person chooses. */
  weekdays: number[] | null;
  monthDay: string | null;
  start: string | null;
  end: string | null;
};

export const NO_RECURRENCE: RecurrenceDraft = {
  frequency: "NONE",
  interval: "1",
  weekdays: null,
  monthDay: null,
  start: null,
  end: null,
};

function wholeNumber(value: string, max: number) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= max
    ? number
    : null;
}

/** The rule being written, or null while a field is missing or invalid. */
export function readDraft(
  draft: RecurrenceDraft,
  today: string,
  timezone: string,
): RecurrenceInput | null {
  if (draft.frequency === "NONE") return null;
  const startDate = draft.start ?? today;
  const interval = wholeNumber(draft.interval, MAX_INTERVAL);
  const weekdays = draft.weekdays ?? [isoWeekday(startDate)];
  const monthDay = wholeNumber(
    draft.monthDay ?? String(Number(startDate.slice(8))),
    31,
  );
  if (
    interval === null ||
    (draft.frequency === "WEEKLY" && weekdays.length === 0) ||
    (draft.frequency === "MONTHLY" && monthDay === null) ||
    (draft.end !== null && draft.end < startDate)
  )
    return null;
  return {
    frequency: draft.frequency,
    interval,
    ...(draft.frequency === "WEEKLY" ? { weekdays } : {}),
    ...(draft.frequency === "MONTHLY" && monthDay !== null ? { monthDay } : {}),
    startDate,
    endDate: draft.end,
    timezone,
  };
}
