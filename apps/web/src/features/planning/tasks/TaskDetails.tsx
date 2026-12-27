import { Button } from "../../../shared/ui/Button";
import { Modal } from "../../../shared/ui/Modal";
import { Snackbar } from "../../../shared/ui/Snackbar";
import { ProjectPriorityTag } from "../projects/ProjectPriority";
import {
  completionLabel,
  statusActions,
  taskStatusLabel,
  taskSummary,
} from "./task-labels";
import type { OccurrenceStatus, TaskDetail } from "./tasks-api";
import type { useTasks } from "./useTasks";

export function TaskDetails({
  task,
  state,
  readOnly,
  timezone,
  onEdit,
  onStatus,
  onMark,
  onClose,
}: {
  task: TaskDetail;
  state: ReturnType<typeof useTasks>;
  readOnly: boolean;
  timezone: string;
  onEdit: () => void;
  onStatus: (status: OccurrenceStatus) => void;
  onMark: (itemId: string, isDone: boolean) => void;
  onClose: () => void;
}) {
  const { occurrence } = task;
  const writable = !readOnly && !task.archivedAt && occurrence !== null;
  const open =
    occurrence?.status === "TODO" || occurrence?.status === "IN_PROGRESS";
  const done = new Set(
    occurrence?.checklist.filter(({ isDone }) => isDone).map(({ id }) => id),
  );
  const completion = completionLabel(task, timezone);
  return (
    <Modal
      title={task.title}
      titleId="task-detail-title"
      pending={state.pending}
      onCancel={onClose}
    >
      <Snackbar
        tone="error"
        message={state.error}
        onDismiss={state.clearError}
      />
      {taskStatusLabel(task) && (
        <span className="cherry-project-status">{taskStatusLabel(task)}</span>
      )}
      <p className="cherry-muted">{taskSummary(task)}</p>
      {completion && <p className="cherry-muted">{completion}</p>}
      {task.priority && (
        <p>
          <ProjectPriorityTag value={task.priority} />
        </p>
      )}
      {task.notes && <p className="cherry-project-copy">{task.notes}</p>}
      {task.checklist.length > 0 && (
        <ul
          className="cherry-task-items"
          aria-label="Checklist"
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
      )}
      {writable && !open && task.checklist.length > 0 && (
        <p className="cherry-muted">
          Reabra a tarefa para alterar o checklist.
        </p>
      )}
      {writable && (
        <div
          className="cherry-area-actions"
          role="group"
          aria-label="Mudar estado"
        >
          {statusActions(occurrence.status).map(({ status, label }) => (
            <Button
              key={status}
              variant="secondary"
              disabled={state.pending}
              onClick={() => onStatus(status)}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      <div className="cherry-modal-actions">
        <Button data-dialog-initial-focus variant="secondary" onClick={onClose}>
          Fechar
        </Button>
        {!readOnly && (
          <Button disabled={state.pending} onClick={onEdit}>
            Editar tarefa
          </Button>
        )}
      </div>
    </Modal>
  );
}
