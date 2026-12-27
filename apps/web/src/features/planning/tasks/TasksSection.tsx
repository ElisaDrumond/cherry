import { Button } from "../../../shared/ui/Button";
import { Snackbar } from "../../../shared/ui/Snackbar";
import { TaskList } from "./TaskList";
import { OCCURRENCE_LABELS } from "./task-labels";
import { OCCURRENCE_STATUSES } from "./tasks-api";
import { useTaskActions } from "./useTaskActions";
import { useTasks } from "./useTasks";

export function TasksSection({
  actionPlanId,
  planTitle,
  timezone,
  readOnlyReason = "",
  busy = false,
  emptyMessage,
  onSessionEnded,
  onNotice,
}: {
  actionPlanId: string | null;
  planTitle: string;
  timezone: string;
  readOnlyReason?: string;
  busy?: boolean;
  emptyMessage: string;
  onSessionEnded: () => void;
  onNotice: (message: string) => void;
}) {
  const state = useTasks(actionPlanId, onSessionEnded, onNotice);
  // Several plans may be open at once, so every id carries its scope.
  const scope = actionPlanId ?? "inbox";
  const titleId = `tasks-title-${scope}`;
  const newTaskId = `new-task-button-${scope}`;
  const actions = useTaskActions(state, { busy, fallbackFocusId: titleId });
  const { modal, disabled } = actions;
  const readOnly = readOnlyReason !== "";

  return (
    <section
      id={`tasks-${scope}`}
      className="cherry-stack cherry-tasks"
      aria-labelledby={titleId}
    >
      <div
        className={actionPlanId ? "cherry-section-head" : "cherry-page-head"}
      >
        {actionPlanId ? (
          <h2 id={titleId} tabIndex={-1}>
            Tarefas
          </h2>
        ) : (
          <div>
            <h1 id={titleId} tabIndex={-1} className="cherry-heading">
              Inbox
            </h1>
            <p className="cherry-muted">
              Guarde aqui o que ainda não faz parte de um plano.
            </p>
          </div>
        )}
        <Button
          id={newTaskId}
          disabled={disabled || readOnly || Boolean(state.loadError)}
          onClick={() => actions.create(newTaskId)}
        >
          Nova tarefa
        </Button>
      </div>
      {readOnly && <p className="cherry-note">{readOnlyReason}</p>}
      <div className="cherry-filters">
        <label className="sr-only" htmlFor={`task-filter-${scope}`}>
          Mostrar tarefas
        </label>
        <select
          id={`task-filter-${scope}`}
          className="cherry-select"
          value={state.filter}
          disabled={state.pending || busy || modal !== null}
          onChange={(event) =>
            state.changeFilter(
              event.target.value === "archived" ? "archived" : "active",
            )
          }
        >
          <option value="active">Não arquivadas</option>
          <option value="archived">Arquivadas</option>
        </select>
        <label className="sr-only" htmlFor={`task-status-filter-${scope}`}>
          Estado
        </label>
        <select
          id={`task-status-filter-${scope}`}
          className="cherry-select"
          value={state.statusFilter}
          disabled={state.pending || busy || modal !== null}
          onChange={(event) =>
            state.changeStatusFilter(
              OCCURRENCE_STATUSES.find(
                (status) => status === event.target.value,
              ) ?? "all",
            )
          }
        >
          <option value="all">Todos os estados</option>
          {OCCURRENCE_STATUSES.map((status) => (
            <option key={status} value={status}>
              {OCCURRENCE_LABELS[status]}
            </option>
          ))}
        </select>
      </div>
      {!modal && !actions.opened && (
        <Snackbar
          tone="error"
          message={state.error}
          onDismiss={state.clearError}
        />
      )}
      <div aria-busy={state.loading}>
        {state.loading && !state.page && (
          <p role="status">Carregando tarefas…</p>
        )}
        {state.loadError && (
          <div className="cherry-area-field">
            <p role="alert" className="cherry-muted">
              {state.loadError}
            </p>
            <Button variant="secondary" onClick={state.reload}>
              Tentar novamente
            </Button>
          </div>
        )}
        {state.page?.items.length === 0 && (
          <p className="cherry-muted">
            {state.statusFilter !== "all"
              ? "Nenhuma tarefa neste estado."
              : state.filter === "archived"
                ? "Nenhuma tarefa arquivada."
                : readOnly
                  ? "Nenhuma tarefa por aqui."
                  : emptyMessage}
          </p>
        )}
        <TaskList
          state={state}
          actions={actions}
          label="Tarefas"
          planTitle={planTitle}
          timezone={timezone}
          readOnly={readOnly}
        />
        {(state.hasPrevious || state.page?.nextCursor) && (
          <div className="cherry-area-actions">
            <Button
              variant="secondary"
              disabled={disabled || !state.hasPrevious}
              onClick={state.previous}
            >
              Anterior
            </Button>
            <Button
              variant="secondary"
              disabled={disabled || !state.page?.nextCursor}
              onClick={state.next}
            >
              Próxima
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
