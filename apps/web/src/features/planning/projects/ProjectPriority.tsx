import { useEffect, useRef, useState } from "react";
import { isPriority, PRIORITY_LABELS } from "./projects-api";

function PriorityDot({ value }: { value: string }) {
  return (
    <span
      className="cherry-priority-dot"
      data-priority={isPriority(value) ? value : ""}
      aria-hidden="true"
    />
  );
}

function label(value: string) {
  return isPriority(value)
    ? PRIORITY_LABELS[value]
    : value
      ? `Valor anterior (${value})`
      : "Sem prioridade";
}

export function ProjectPriorityTag({ value }: { value: string }) {
  return (
    <span
      className="cherry-project-priority"
      data-priority={isPriority(value) ? value : ""}
    >
      <PriorityDot value={value} />
      {isPriority(value) ? PRIORITY_LABELS[value] : value}
    </span>
  );
}

export function ProjectPriorityPicker({
  value,
  disabled,
  onChange,
  prefix = "project",
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  prefix?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const options = [
    "",
    ...Object.keys(PRIORITY_LABELS),
    ...(value && !isPriority(value) ? [value] : []),
  ];

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div
      className="cherry-area-field cherry-priority-picker"
      ref={root}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
      onBlur={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          setOpen(false);
      }}
    >
      <label htmlFor={`${prefix}-priority`}>Prioridade (opcional)</label>
      <button
        ref={trigger}
        type="button"
        id={`${prefix}-priority`}
        className="cherry-input cherry-color-trigger"
        aria-label={`Prioridade (opcional): ${label(value)}`}
        aria-expanded={open}
        aria-controls={`${prefix}-priority-options`}
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        <PriorityDot value={value} />
        <span>{label(value)}</span>
        <span className="cherry-color-chevron" aria-hidden="true">
          {open ? "⌃" : "⌄"}
        </span>
      </button>
      <fieldset
        className="cherry-priority-options"
        id={`${prefix}-priority-options`}
        hidden={!open}
        disabled={disabled}
      >
        <legend className="sr-only">Escolher prioridade</legend>
        {options.map((option) => (
          <button
            type="button"
            key={option}
            data-priority={isPriority(option) ? option : ""}
            aria-pressed={value === option}
            onClick={() => {
              onChange(option);
              close();
            }}
          >
            <PriorityDot value={option} />
            <span>{label(option)}</span>
            {value === option && (
              <span className="cherry-priority-selected" aria-hidden="true">
                ✓
              </span>
            )}
          </button>
        ))}
      </fieldset>
    </div>
  );
}
