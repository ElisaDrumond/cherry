import { useEffect, useRef, useState } from "react";
import {
  calendarDays,
  civilMonth,
  initialCalendarMonth,
  isSelectableStart,
  shiftCalendarMonth,
} from "./civil-calendar";
import { formatProjectDate } from "./projects-api";

type Field = "start" | "due";
const FIELDS = [
  ["start", "Início previsto"],
  ["due", "Término previsto"],
] as const;
const DUE_FIELD = [["due", "Prazo (opcional)"]] as const;
const MONTHS = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];
const WEEKDAYS = ["D", "S", "T", "Q", "Q", "S", "S"];

function Calendar({
  value,
  label,
  today,
  restrictPast,
  onSelect,
  disabled,
  id,
  dayOnly,
  emptyLabel,
}: {
  value: string | null;
  label: string;
  today: string;
  restrictPast: boolean;
  onSelect: (value: string | null) => void;
  disabled: boolean;
  id: string;
  dayOnly: boolean;
  emptyLabel: string;
}) {
  const [view, setView] = useState(() =>
    initialCalendarMonth(
      value && (!restrictPast || isSelectableStart(value, today))
        ? value
        : null,
      today,
    ),
  );
  const [mode, setMode] = useState<"month" | "day">(
    dayOnly || value?.length === 10 ? "day" : "month",
  );
  const initialFocus = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    initialFocus.current?.focus();
  }, []);
  const previous = shiftCalendarMonth(view, mode === "month" ? -12 : -1);
  const next = shiftCalendarMonth(view, mode === "month" ? 12 : 1);
  const monthValue = civilMonth(view);
  const lowerLimit = restrictPast
    ? mode === "month"
      ? String(view.year).padStart(4, "0") <= today.slice(0, 4)
      : monthValue <= today.slice(0, 7)
    : mode === "month"
      ? view.year === 1
      : monthValue === "0001-01";
  const upperLimit =
    mode === "month" ? view.year === 9999 : monthValue === "9999-12";

  return (
    <fieldset
      className="cherry-project-calendar"
      disabled={disabled}
      id={id}
      data-calendar-year={view.year}
      data-calendar-month={view.month}
    >
      <legend className="sr-only">{label}</legend>
      {!dayOnly && (
        <div
          className="cherry-calendar-modes"
          role="group"
          aria-label="Precisão da data"
        >
          <button
            ref={mode === "month" ? initialFocus : undefined}
            type="button"
            aria-pressed={mode === "month"}
            onClick={() => setMode("month")}
          >
            Mês aproximado
          </button>
          <button
            ref={mode === "day" ? initialFocus : undefined}
            type="button"
            aria-pressed={mode === "day"}
            onClick={() => setMode("day")}
          >
            Dia exato
          </button>
        </div>
      )}
      <div className="cherry-calendar-navigation">
        <button
          ref={dayOnly ? initialFocus : undefined}
          type="button"
          aria-label={mode === "month" ? "Ano anterior" : "Mês anterior"}
          disabled={lowerLimit}
          onClick={() =>
            setView(
              restrictPast && civilMonth(previous) < today.slice(0, 7)
                ? initialCalendarMonth(null, today)
                : previous,
            )
          }
        >
          ‹
        </button>
        <strong aria-live="polite">
          {mode === "month" ? view.year : formatProjectDate(monthValue)}
        </strong>
        <button
          type="button"
          aria-label={mode === "month" ? "Próximo ano" : "Próximo mês"}
          disabled={upperLimit}
          onClick={() => setView(next)}
        >
          ›
        </button>
      </div>
      <div className="cherry-calendar-grid" data-mode={mode}>
        {mode === "month" ? (
          MONTHS.map((name, index) => {
            const option = civilMonth({ year: view.year, month: index + 1 });
            return (
              <button
                key={name}
                type="button"
                aria-label={formatProjectDate(option)}
                aria-pressed={value === option}
                data-calendar-value={option}
                disabled={restrictPast && !isSelectableStart(option, today)}
                onClick={() => onSelect(option)}
              >
                {name}
              </button>
            );
          })
        ) : (
          <>
            {WEEKDAYS.map((day, index) => (
              <span
                className="cherry-calendar-weekday"
                aria-hidden="true"
                key={`weekday-${index}`}
              >
                {day}
              </span>
            ))}
            {calendarDays(view).map((day, index) => {
              if (day === null)
                return <span key={`empty-${index}`} aria-hidden="true" />;
              const option = `${monthValue}-${String(day).padStart(2, "0")}`;
              return (
                <button
                  key={option}
                  type="button"
                  aria-label={formatProjectDate(option)}
                  aria-pressed={value === option}
                  data-calendar-value={option}
                  disabled={restrictPast && !isSelectableStart(option, today)}
                  onClick={() => onSelect(option)}
                >
                  {day}
                </button>
              );
            })}
          </>
        )}
      </div>
      <button
        type="button"
        className="cherry-calendar-clear"
        onClick={() => onSelect(null)}
      >
        {emptyLabel}
      </button>
    </fieldset>
  );
}

export function ProjectPeriodFields({
  today,
  start,
  due,
  onChange,
  disabled,
  restrictPast = true,
  prefix = "project",
  dueOnly = false,
}: {
  today: string;
  start: string | null;
  due: string | null;
  disabled: boolean;
  restrictPast?: boolean;
  prefix?: string;
  /** Shows a single exact day, without a start or an approximate month. */
  dueOnly?: boolean;
  onChange: (field: Field, value: string | null) => void;
}) {
  const [active, setActive] = useState<Field | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const emptyLabel = dueOnly ? "Sem prazo" : "Sem previsão";

  useEffect(() => {
    if (!active) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setActive(null);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [active]);

  function close(field: Field) {
    setActive(null);
    root.current
      ?.querySelector<HTMLButtonElement>(`#${prefix}-${field}`)
      ?.focus();
  }

  return (
    <div
      ref={root}
      className="cherry-project-period"
      onKeyDown={(event) => {
        if (event.key === "Escape" && active) {
          event.preventDefault();
          event.stopPropagation();
          close(active);
        }
      }}
      onBlur={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          setActive(null);
      }}
    >
      <div className={dueOnly ? undefined : "cherry-project-form-grid"}>
        {(dueOnly ? DUE_FIELD : FIELDS).map(([field, label]) => {
          const value = field === "start" ? start : due;
          const display = value ? formatProjectDate(value) : emptyLabel;
          return (
            <div className="cherry-area-field" key={field}>
              <label htmlFor={`${prefix}-${field}`}>{label}</label>
              <button
                type="button"
                id={`${prefix}-${field}`}
                className="cherry-input cherry-project-date-trigger"
                aria-label={`${label}: ${display}`}
                aria-expanded={active === field}
                aria-controls={
                  active === field ? `${prefix}-calendar` : undefined
                }
                disabled={disabled}
                onClick={() => setActive(active === field ? null : field)}
              >
                <span data-empty={!value}>{display}</span>
                <svg
                  aria-hidden="true"
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="5" width="18" height="16" rx="3" />
                  <path d="M7 3v4M17 3v4M3 10h18" />
                </svg>
              </button>
            </div>
          );
        })}
      </div>
      {active && (
        <div className="cherry-calendar-position" data-field={active}>
          <Calendar
            id={`${prefix}-calendar`}
            key={active}
            value={active === "start" ? start : due}
            today={
              active === "due" && start && start > today
                ? start.length === 7
                  ? `${start}-01`
                  : start
                : today
            }
            restrictPast={restrictPast}
            dayOnly={dueOnly}
            emptyLabel={emptyLabel}
            label={
              active === "start"
                ? "Início previsto"
                : dueOnly
                  ? "Prazo"
                  : "Término previsto"
            }
            disabled={disabled}
            onSelect={(value) => {
              onChange(active, value);
              close(active);
            }}
          />
        </div>
      )}
    </div>
  );
}
