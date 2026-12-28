import { OptionChips } from "../../../shared/ui/OptionChips";
import { ProjectPeriodFields } from "../projects/ProjectPeriodFields";
import {
  isoWeekday,
  MAX_INTERVAL,
  readDraft,
  recurrenceLabel,
  WEEKDAYS,
} from "./recurrence";
import type { RecurrenceDraft, RecurrenceFrequency } from "./recurrence";

const OPTIONS = [
  { value: "NONE", label: "Não se repete" },
  { value: "DAILY", label: "Diária" },
  { value: "WEEKLY", label: "Semanal" },
  { value: "MONTHLY", label: "Mensal" },
] as const;
const UNITS: Record<RecurrenceFrequency, string> = {
  DAILY: "dias",
  WEEKLY: "semanas",
  MONTHLY: "meses",
};

export function RecurrenceFields({
  draft,
  today,
  timezone,
  disabled,
  onChange,
}: {
  draft: RecurrenceDraft;
  today: string;
  timezone: string;
  disabled: boolean;
  onChange: (draft: RecurrenceDraft) => void;
}) {
  const start = draft.start ?? today;
  const weekdays = draft.weekdays ?? [isoWeekday(start)];
  const monthDay = draft.monthDay ?? String(Number(start.slice(8)));
  const rule = readDraft(draft, today, timezone);
  const change = (fields: Partial<RecurrenceDraft>) =>
    onChange({ ...draft, ...fields });
  return (
    <>
      <OptionChips
        legend="Repetição"
        name="task-recurrence"
        value={draft.frequency}
        options={[...OPTIONS]}
        disabled={disabled}
        onChange={(frequency) => change({ frequency })}
      />
      {draft.frequency !== "NONE" && (
        <>
          <div className="cherry-project-form-grid">
            <div>
              <label className="cherry-label" htmlFor="task-interval">
                Repetir a cada ({UNITS[draft.frequency]})
              </label>
              <input
                id="task-interval"
                className="cherry-input"
                type="number"
                inputMode="numeric"
                required
                min={1}
                max={MAX_INTERVAL}
                step={1}
                value={draft.interval}
                disabled={disabled}
                onChange={(event) => change({ interval: event.target.value })}
              />
            </div>
            {draft.frequency === "MONTHLY" && (
              <div>
                <label className="cherry-label" htmlFor="task-month-day">
                  Dia do mês
                </label>
                <input
                  id="task-month-day"
                  className="cherry-input"
                  type="number"
                  inputMode="numeric"
                  required
                  min={1}
                  max={31}
                  step={1}
                  value={monthDay}
                  disabled={disabled}
                  onChange={(event) => change({ monthDay: event.target.value })}
                />
              </div>
            )}
          </div>
          {draft.frequency === "WEEKLY" && (
            <fieldset className="cherry-options" disabled={disabled}>
              <legend className="cherry-label">Dias da semana</legend>
              <div className="cherry-chips">
                {WEEKDAYS.map(({ value, label }) => (
                  <label className="cherry-chip" key={value}>
                    <input
                      type="checkbox"
                      name="task-weekday"
                      value={value}
                      checked={weekdays.includes(value)}
                      onChange={(event) =>
                        change({
                          weekdays: event.target.checked
                            ? [...weekdays, value].sort((a, b) => a - b)
                            : weekdays.filter((day) => day !== value),
                        })
                      }
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <ProjectPeriodFields
            prefix="task-series"
            dayOnly
            labels={{ start: "Início", due: "Término" }}
            emptyLabels={{ start: "Começar hoje", due: "Sem término" }}
            today={today}
            start={start}
            due={draft.end}
            disabled={disabled}
            onChange={(field, value) => {
              if (field === "due") change({ end: value });
              else
                change({
                  start: value,
                  // An end before the new start would never be valid.
                  end:
                    draft.end && draft.end < (value ?? today)
                      ? null
                      : draft.end,
                });
            }}
          />
          <div className="cherry-muted" aria-live="polite">
            <p>
              {rule
                ? `${recurrenceLabel(rule)}. Cada data tem prazo, estado e checklist próprios.`
                : draft.frequency === "WEEKLY" && weekdays.length === 0
                  ? "Escolha pelo menos um dia da semana."
                  : "Revise os números da repetição."}
            </p>
            {rule?.monthDay !== undefined && rule.monthDay > 28 && (
              <p>Meses sem o dia {rule.monthDay} são pulados.</p>
            )}
            <p>As datas seguem o fuso {timezone}, mesmo se você viajar.</p>
          </div>
        </>
      )}
    </>
  );
}
