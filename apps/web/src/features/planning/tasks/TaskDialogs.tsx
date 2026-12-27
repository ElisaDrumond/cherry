import { Button } from "../../../shared/ui/Button";
import { Modal } from "../../../shared/ui/Modal";
import { Snackbar } from "../../../shared/ui/Snackbar";
import { TaskForm } from "./TaskForm";
import { TaskDetails } from "./TaskDetails";
import type { OccurrenceStatus, TaskDetail, TaskFields } from "./tasks-api";
import type { useTasks } from "./useTasks";

export type TaskModal =
  | { kind: "create" }
  | { kind: "view" | "edit" | "archive"; task: TaskDetail }
  | { kind: "status"; status: OccurrenceStatus; task: TaskDetail };

function sessionsNote(count: number) {
  return `Esta tarefa tem ${count} sessão(ões) futura(s) ou em andamento. Elas permanecerão intactas.`;
}

export function TaskDialogs({
  modal,
  state,
  readOnly,
  timezone,
  onEdit,
  onClose,
  onSave,
  onArchive,
  onStatus,
  onConfirmStatus,
  onMark,
}: {
  modal: TaskModal | null;
  state: ReturnType<typeof useTasks>;
  readOnly: boolean;
  timezone: string;
  onEdit: (task: TaskDetail) => void;
  onClose: () => void;
  onSave: (fields: TaskFields) => void;
  onArchive: (task: TaskDetail) => void;
  onStatus: (task: TaskDetail, status: OccurrenceStatus) => void;
  onConfirmStatus: (task: TaskDetail, status: OccurrenceStatus) => void;
  onMark: (task: TaskDetail, itemId: string, isDone: boolean) => void;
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
  if (modal.kind === "status") {
    const cancelling = modal.status === "CANCELLED";
    return (
      <Modal
        title={`${cancelling ? "Cancelar" : "Concluir"} ${task.title}?`}
        titleId="task-status-title"
        descriptionId="task-status-description"
        pending={state.pending}
        onCancel={onClose}
      >
        <Snackbar
          tone="error"
          message={state.error}
          onDismiss={state.clearError}
        />
        <div id="task-status-description">
          {cancelling && (
            <p>
              A tarefa continua na lista como cancelada, com o checklist
              preservado, e pode ser reaberta.
            </p>
          )}
          {task.futureSessions > 0 && (
            <p>{sessionsNote(task.futureSessions)}</p>
          )}
        </div>
        <div className="cherry-modal-actions">
          <Button
            data-dialog-initial-focus
            variant="secondary"
            disabled={state.pending}
            onClick={onClose}
          >
            Voltar
          </Button>
          <Button
            busy={state.pending}
            onClick={() => onConfirmStatus(task, modal.status)}
          >
            {cancelling ? "Cancelar tarefa" : "Concluir tarefa"}
          </Button>
        </div>
      </Modal>
    );
  }
  return (
    <TaskDetails
      task={task}
      state={state}
      readOnly={readOnly}
      timezone={timezone}
      onEdit={() => onEdit(task)}
      onStatus={(status) => onStatus(task, status)}
      onMark={(itemId, isDone) => onMark(task, itemId, isDone)}
      onClose={onClose}
    />
  );
}
