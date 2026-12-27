import { useEffect, useRef, useState } from "react";
import { Button } from "../../../shared/ui/Button";
import { Snackbar } from "../../../shared/ui/Snackbar";
import { PlanningActionsMenu } from "../PlanningActionsMenu";
import { ProjectPriorityTag } from "../projects/ProjectPriority";
import { TaskDialogs } from "./TaskDialogs";
import type { TaskModal } from "./TaskDialogs";
import { OCCURRENCE_LABELS, taskStatusLabel, taskSummary } from "./task-labels";
import { OCCURRENCE_STATUSES } from "./tasks-api";
import type {
  OccurrenceStatus,
  Task,
  TaskDetail,
  TaskFields,
} from "./tasks-api";
import { useTasks } from "./useTasks";

export function TasksSection({
  actionPlanId,
  timezone,
  readOnlyReason = "",
  busy = false,
  emptyMessage,
  onSessionEnded,
  onNotice,
}: {
  actionPlanId: string | null;
  timezone: string;
  readOnlyReason?: string;
  busy?: boolean;
  emptyMessage: string;
  onSessionEnded: () => void;
  onNotice: (message: string) => void;
}) {
  const state = useTasks(actionPlanId, onSessionEnded, onNotice);
  const [modal, setModal] = useState<TaskModal | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const focusTarget = useRef<string | null>(null);
  const readOnly = readOnlyReason !== "";
  const disabled = busy || state.pending || state.loading || modal !== null;

  useEffect(() => {
    if (modal || state.pending || state.loading || !focusTarget.current) return;
    const target = document.getElementById(focusTarget.current);
    focusTarget.current = null;
    if (target instanceof HTMLButtonElement && !target.disabled) target.focus();
    else title.current?.focus();
  }, [modal, state.pending, state.loading]);

  function close() {
    setModal(null);
  }

  async function open(task: Task, kind: "view" | "edit" | "archive") {
    focusTarget.current =
      kind === "view" ? `task-open-${task.id}` : `task-menu-trigger-${task.id}`;
    const current = await (kind === "view" && task.occurrence
      ? state.loadOccurrence(task)
      : state.loadForAction(task.id));
    if (current) setModal({ kind, task: current });
  }

  async function save(fields: TaskFields) {
    if (!modal) return;
    if (
      await state.save(fields, modal.kind === "edit" ? modal.task : undefined)
    )
      close();
  }

  async function archive(task: TaskDetail) {
    if (await state.archive(task)) close();
  }

  async function confirmStatus(task: TaskDetail, status: OccurrenceStatus) {
    if (await state.changeStatus(task, status)) close();
  }

  // Cancelling is always confirmed; completing only when time is reserved.
  function changeStatus(task: TaskDetail, status: OccurrenceStatus) {
    if (
      status === "CANCELLED" ||
      (status === "DONE" && task.futureSessions > 0)
    ) {
      state.clearError();
      setModal({ kind: "status", status, task });
    } else void confirmStatus(task, status);
  }

  async function mark(task: TaskDetail, itemId: string, isDone: boolean) {
    const updated = await state.markItem(task, itemId, isDone);
    if (updated)
      setModal((current) =>
        current?.kind === "view" && current.task.id === updated.id
          ? { kind: "view", task: updated }
          : current,
      );
  }

  return (
    <section
      id="tasks"
      className="cherry-stack cherry-plans"
      aria-labelledby="tasks-title"
    >
      <div className="cherry-project-card-header">
        <h2
          id="tasks-title"
          ref={title}
          tabIndex={-1}
          className="cherry-subheading"
        >
          Tarefas
        </h2>
        <Button
          id="new-task-button"
          disabled={disabled || readOnly || Boolean(state.loadError)}
          onClick={() => {
            state.clearError();
            focusTarget.current = "new-task-button";
            setModal({ kind: "create" });
          }}
        >
          Nova tarefa
        </Button>
      </div>
      {readOnly && <p className="cherry-muted">{readOnlyReason}</p>}
      <div className="cherry-task-filters">
        <div className="cherry-area-field cherry-plan-filter">
          <label htmlFor="task-filter">Mostrar tarefas</label>
          <select
            id="task-filter"
            className="cherry-input"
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
        </div>
        <div className="cherry-area-field cherry-plan-filter">
          <label htmlFor="task-status-filter">Estado</label>
          <select
            id="task-status-filter"
            className="cherry-input"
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
      </div>
      {!modal && (
        <Snackbar
          tone="error"
          message={state.error}
          onDismiss={state.clearError}
        />
      )}
      <div aria-busy={state.loading}>
        {state.loading && <p role="status">Carregando tarefas…</p>}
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
        <ul className="cherry-areas-list">
          {state.page?.items.map((task) => (
            <li
              key={task.id}
              className="cherry-record cherry-area-record cherry-plan-record"
              data-task-id={task.id}
            >
              <div className="cherry-plan-content">
                <button
                  type="button"
                  id={`task-open-${task.id}`}
                  className="cherry-plan-name"
                  disabled={disabled}
                  aria-label={`Ver tarefa ${task.title}`}
                  onClick={() => void open(task, "view")}
                >
                  {task.title}
                </button>
                <p className="cherry-muted cherry-plan-period">
                  {taskSummary(task)}
                </p>
                {task.priority && <ProjectPriorityTag value={task.priority} />}
              </div>
              {taskStatusLabel(task) && (
                <span className="cherry-project-status">
                  {taskStatusLabel(task)}
                </span>
              )}
              {!readOnly && (
                <PlanningActionsMenu
                  record={{
                    id: task.id,
                    title: task.title,
                    status: task.archivedAt ? "ARCHIVED" : "ACTIVE",
                  }}
                  prefix="task"
                  disabled={disabled}
                  onEdit={() => void open(task, "edit")}
                  onArchive={() => {
                    if (!task.archivedAt) {
                      void open(task, "archive");
                      return;
                    }
                    focusTarget.current = `task-menu-trigger-${task.id}`;
                    void state.restore(task);
                  }}
                />
              )}
            </li>
          ))}
        </ul>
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
      <TaskDialogs
        modal={modal}
        state={state}
        readOnly={readOnly}
        timezone={timezone}
        onEdit={(task) => {
          state.clearError();
          setModal({ kind: "edit", task });
        }}
        onClose={close}
        onSave={(fields) => void save(fields)}
        onArchive={(task) => void archive(task)}
        onStatus={changeStatus}
        onConfirmStatus={(task, status) => void confirmStatus(task, status)}
        onMark={(task, itemId, isDone) => void mark(task, itemId, isDone)}
      />
    </section>
  );
}
