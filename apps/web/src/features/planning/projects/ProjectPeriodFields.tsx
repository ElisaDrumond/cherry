import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Icon } from "../../../shared/ui/Icon";
import {
  calendarDays,
  civilMonth,
  initialCalendarMonth,
  isSelectableStart,
  shiftCalendarMonth,
} from "./civil-calendar";
import { formatProjectDate } from "./projects-api";

type Field = "start" | "due";
const FIELDS: readonly Field[] = ["start", "due"];
const DUE_FIELD: readonly Field[] = ["due"];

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
  const root = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    initialFocus.current?.focus();
    // The whole calendar, not only the focused control. Missing in jsdom.
    if ("scrollIntoView" in Element.prototype)
      root.current?.scrollIntoView({ block: "nearest" });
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
      ref={root}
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
          <Icon name="chevron" />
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
          <Icon name="chevron" />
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
  dayOnly = dueOnly,
  labels,
  emptyLabels,
  beside,
}: {
  today: string;
  start: string | null;
  due: string | null;
  disabled: boolean;
  restrictPast?: boolean;
  prefix?: string;
  /** Shows a single exact day, without a start or an approximate month. */
  dueOnly?: boolean;
  /** Exact days only, for periods that cannot be approximate. */
  dayOnly?: boolean;
  labels?: Record<Field, string>;
  emptyLabels?: Record<Field, string>;
  /** A related field for the second column when there is a single date. */
  beside?: ReactNode;
  onChange: (field: Field, value: string | null) => void;
}) {
  const [active, setActive] = useState<Field | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const labelOf = (field: Field) =>
    labels?.[field] ??
    (dueOnly
      ? "Prazo"
      : field === "start"
        ? "Início previsto"
        : "Término previsto");
  const emptyLabelOf = (field: Field) =>
    emptyLabels?.[field] ?? (dueOnly ? "Sem prazo" : "Sem previsão");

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
      <div className="cherry-project-form-grid">
        {(dueOnly ? DUE_FIELD : FIELDS).map((field) => {
          const label = labelOf(field);
          const value = field === "start" ? start : due;
          const display = value
            ? formatProjectDate(value)
            : emptyLabelOf(field);
          return (
            <div key={field}>
              <label className="cherry-label" htmlFor={`${prefix}-${field}`}>
                {label}
              </label>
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
                <Icon name="calendar" />
              </button>
            </div>
          );
        })}
        {beside}
      </div>
      {active && (
        <div
          className="cherry-calendar-position"
          data-side={active === "due" && !dueOnly ? "end" : undefined}
        >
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
            dayOnly={dayOnly}
            emptyLabel={emptyLabelOf(active)}
            label={labelOf(active)}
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
