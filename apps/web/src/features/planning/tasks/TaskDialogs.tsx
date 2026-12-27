import { Button } from "../../../shared/ui/Button";
import { Modal } from "../../../shared/ui/Modal";
import { Snackbar } from "../../../shared/ui/Snackbar";
import { ProjectPriorityTag } from "../projects/ProjectPriority";
import { TaskForm } from "./TaskForm";
import { taskStatusLabel, taskSummary } from "./task-labels";
import type { TaskDetail, TaskFields } from "./tasks-api";
import type { useTasks } from "./useTasks";

export type TaskModal =
  { kind: "create" } | { kind: "view" | "edit" | "archive"; task: TaskDetail };

export function TaskDialogs({
  modal,
  state,
  readOnly,
  timezone,
  onEdit,
  onClose,
  onSave,
  onArchive,
}: {
  modal: TaskModal | null;
  state: ReturnType<typeof useTasks>;
  readOnly: boolean;
  timezone: string;
  onEdit: (task: TaskDetail) => void;
  onClose: () => void;
  onSave: (fields: TaskFields) => void;
  onArchive: (task: TaskDetail) => void;
}) {
  if (!modal) return null;
  if (modal.kind === "create" || modal.kind === "edit")
    return (
      <Modal
        title={modal.kind === "create" ? "Nova tarefa" : "Editar tarefa"}
        titleId="task-form-title"
        pending={state.pending}
        onCancel={onClose}
      >
        <TaskForm
          key={modal.kind === "edit" ? modal.task.id : "new"}
          task={modal.kind === "edit" ? modal.task : undefined}
          timezone={timezone}
          pending={state.pending}
          error={state.error}
          onDismissError={state.clearError}
          onSave={onSave}
          onCancel={onClose}
        />
      </Modal>
    );
  const { task } = modal;
  if (modal.kind === "archive")
    return (
      <Modal
        title={`Arquivar ${task.title}?`}
        titleId="task-archive-title"
        descriptionId="task-archive-description"
        pending={state.pending}
        onCancel={onClose}
      >
        <Snackbar
          tone="error"
          message={state.error}
          onDismiss={state.clearError}
        />
        <p id="task-archive-description">
          {task.futureSessions > 0
            ? `Esta tarefa tem ${task.futureSessions} sessão(ões) futura(s) ou em andamento. Elas permanecerão intactas, assim como o histórico da tarefa.`
            : "A tarefa sai da lista principal, sem perder o histórico."}
        </p>
        <div className="cherry-modal-actions">
          <Button
            data-dialog-initial-focus
            variant="secondary"
            disabled={state.pending}
            onClick={onClose}
          >
            Cancelar
          </Button>
          <Button busy={state.pending} onClick={() => onArchive(task)}>
            Arquivar tarefa
          </Button>
        </div>
      </Modal>
    );
  return (
    <Modal
      title={task.title}
      titleId="task-detail-title"
      pending={state.pending}
      onCancel={onClose}
    >
      {taskStatusLabel(task) && (
        <span className="cherry-project-status">{taskStatusLabel(task)}</span>
      )}
      <p className="cherry-muted">{taskSummary(task)}</p>
      {task.priority && (
        <p>
          <ProjectPriorityTag value={task.priority} />
        </p>
      )}
      {task.notes && <p className="cherry-project-copy">{task.notes}</p>}
      {task.checklist.length > 0 && (
        <ul className="cherry-task-items" aria-label="Checklist">
          {task.checklist.map((item) => (
            <li key={item.id}>{item.label}</li>
          ))}
        </ul>
      )}
      <div className="cherry-modal-actions">
        <Button data-dialog-initial-focus variant="secondary" onClick={onClose}>
          Fechar
        </Button>
        {!readOnly && (
          <Button onClick={() => onEdit(task)}>Editar tarefa</Button>
        )}
      </div>
    </Modal>
  );
}
