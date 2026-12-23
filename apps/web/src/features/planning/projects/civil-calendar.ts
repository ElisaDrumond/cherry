export type CalendarMonth = { year: number; month: number };

export function civilToday(timezone: string, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function isSelectableStart(value: string, today: string) {
  return value >= today.slice(0, value.length);
}

export function initialCalendarMonth(
  value: string | null,
  today: string,
): CalendarMonth {
  const date = value ?? today;
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) };
}

export function civilMonth({ year, month }: CalendarMonth) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

export function shiftCalendarMonth(
  view: CalendarMonth,
  offset: number,
): CalendarMonth {
  const index = Math.max(
    0,
    Math.min(9999 * 12 - 1, (view.year - 1) * 12 + view.month - 1 + offset),
  );
  return { year: Math.floor(index / 12) + 1, month: (index % 12) + 1 };
}

export function calendarDays(view: CalendarMonth): (number | null)[] {
  const first = new Date(`${civilMonth(view)}-01T00:00:00Z`);
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  return [
    ...Array<null>(first.getUTCDay()).fill(null),
    ...Array.from({ length: last.getUTCDate() }, (_, index) => index + 1),
  ];
}
