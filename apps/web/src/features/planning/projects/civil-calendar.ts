export type CalendarMonth = { year: number; month: number };

export function initialCalendarMonth(
  value: string | null,
  now = new Date(),
): CalendarMonth {
  return value
    ? { year: Number(value.slice(0, 4)), month: Number(value.slice(5, 7)) }
    : { year: now.getFullYear(), month: now.getMonth() + 1 };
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
