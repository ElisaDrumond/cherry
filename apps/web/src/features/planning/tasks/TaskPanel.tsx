import { useLayoutEffect } from "react";
import { Button } from "../../../shared/ui/Button";
import { Icon } from "../../../shared/ui/Icon";
import { Snackbar } from "../../../shared/ui/Snackbar";
import { StatusGlyph } from "../../../shared/ui/StatusGlyph";
import { ProjectPriorityTag } from "../projects/ProjectPriority";
import { formatShortDate } from "../projects/projects-api";
import { OCCURRENCE_TONES } from "../status-tone";
import { recurrenceLabel, recurrencePeriod } from "./recurrence";
import {
  completionLabel,
  dueLabel,
  estimateLabel,
  isOpenStatus,
  statusActions,
  taskStatusLabel,
} from "./task-labels";
import type { OccurrenceStatus, TaskDetail } from "./tasks-api";
import type { useTasks } from "./useTasks";

// Up to 760px the panel covers the screen, so nothing behind it may be reached.
function useCoveredScreen() {
  useLayoutEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const narrow = window.matchMedia("(max-width: 760px)");
    const covered = document.querySelectorAll<HTMLElement>(
      ".cherry-skip, .cherry-sidebar, .cherry-main, .cherry-tabs",
    );
    const cover = (inert: boolean) =>
      covered.forEach((element) => {
        element.inert = inert;
      });
    const update = () => cover(narrow.matches);
    update();
    narrow.addEventListener("change", update);
    return () => {
      narrow.removeEventListener("change", update);
      cover(false);
    };
  }, []);
}

export function TaskPanel({
  task,
  state,
  planTitle,
  timezone,
  readOnly,
  showError,
  onEdit,
  onStatus,
  onMark,
  onDate,
  onClose,
}: {
  task: TaskDetail;
  state: ReturnType<typeof useTasks>;
  planTitle: string;
  timezone: string;
  readOnly: boolean;
  showError: boolean;
  onEdit: () => void;
  onStatus: (status: OccurrenceStatus) => void;
  onMark: (itemId: string, isDone: boolean) => void;
  onDate: (occurrenceId: string) => void;
  onClose: () => void;
}) {
  useCoveredScreen();
  const { occurrence, recurrence } = task;
  const writable = !readOnly && !task.archivedAt && occurrence !== null;
  const open = occurrence !== null && isOpenStatus(occurrence.status);
  const tone = OCCURRENCE_TONES[occurrence?.status ?? "TODO"];
  const done = new Set(
    occurrence?.checklist.filter(({ isDone }) => isDone).map(({ id }) => id),
  );
  const completion = completionLabel(task, timezone);
  return (
    <aside
      id="task-panel"
      className="cherry-task-panel"
      aria-labelledby="task-panel-title"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      {showError && (
        <Snackbar
          tone="error"
          message={state.error}
          onDismiss={state.clearError}
        />
      )}
      <div className="cherry-task-panel-head">
        <span className="cherry-state" data-tone={tone}>
          <StatusGlyph tone={tone} />
          {taskStatusLabel(task)}
        </span>
        <button
          type="button"
          className="cherry-icon-button"
          aria-label="Fechar detalhe"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>
      <h2 id="task-panel-title" tabIndex={-1}>
        {task.title}
      </h2>
      {recurrence && (
        <div
          className="cherry-task-dates"
          role="group"
          aria-label="Datas da repetição"
        >
          {(
            [
              ["back", "Data anterior", task.previous],
              ["forward", "Próxima data", task.next],
            ] as const
          ).map(([icon, label, date]) => (
            <button
              key={icon}
              type="button"
              className="cherry-icon-button"
              data-side={icon}
              aria-label={
                date ? `${label}: ${formatShortDate(date.plannedDate)}` : label
              }
              disabled={!date || state.pending}
              onClick={() => date && onDate(date.id)}
            >
              <Icon name={icon} />
            </button>
          ))}
          <strong className="cherry-date" aria-live="polite">
            {dueLabel(task)}
          </strong>
        </div>
      )}
      <dl className="cherry-task-panel-facts">
        <dt>Plano</dt>
        <dd>{planTitle}</dd>
        <dt>Prazo</dt>
        <dd className="cherry-date">{dueLabel(task)}</dd>
        {recurrence && (
          <>
            <dt>Repetição</dt>
            <dd>
              {recurrenceLabel(recurrence)}. {recurrencePeriod(recurrence)}.
            </dd>
            <dt>Fuso</dt>
            <dd>{recurrence.timezone}</dd>
          </>
        )}
        <dt>Estimativa</dt>
        <dd>{estimateLabel(task.estimateMinutes) || "Sem estimativa"}</dd>
        <dt>Prioridade</dt>
        <dd>
          <ProjectPriorityTag value={task.priority ?? ""} />
        </dd>
        {completion && (
          <>
            <dt>Conclusão</dt>
            <dd className="cherry-date">{completion}</dd>
          </>
        )}
      </dl>
      {task.notes && (
        <section aria-labelledby="task-panel-notes">
          <h3 id="task-panel-notes">Notas</h3>
          <p className="cherry-project-copy">{task.notes}</p>
        </section>
      )}
      {task.checklist.length > 0 && (
        <section aria-labelledby="task-panel-checklist">
          <h3 id="task-panel-checklist">Checklist</h3>
          <ul
            className="cherry-task-items"
            aria-labelledby="task-panel-checklist"
            aria-busy={state.pending}
          >
            {task.checklist.map((item) => (
              <li key={item.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={done.has(item.id)}
                    disabled={!writable || !open}
                    onChange={(event) => onMark(item.id, event.target.checked)}
                  />
                  <span>{item.label}</span>
                </label>
              </li>
            ))}
          </ul>
          {writable && !open && (
            <p className="cherry-muted">
              Reabra a tarefa para alterar o checklist.
            </p>
          )}
        </section>
      )}
      {!readOnly && (
        <div className="cherry-task-panel-actions">
          {writable &&
            statusActions(occurrence.status, recurrence !== null).map(
              ({ status, label }) => (
                <Button
                  key={status}
                  variant={status === "DONE" ? "primary" : "secondary"}
                  disabled={state.pending}
                  onClick={() => onStatus(status)}
                >
                  {label}
                </Button>
              ),
            )}
          <Button variant="quiet" disabled={state.pending} onClick={onEdit}>
            Editar tarefa
          </Button>
        </div>
      )}
    </aside>
  );
}
