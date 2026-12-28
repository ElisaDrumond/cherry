import { Button } from "../../../shared/ui/Button";
import { Modal } from "../../../shared/ui/Modal";
import { Snackbar } from "../../../shared/ui/Snackbar";
import { TaskForm } from "./TaskForm";
import { occurrenceTitle } from "./task-labels";
import type { OccurrenceStatus, TaskDetail } from "./tasks-api";
import type { useTaskActions } from "./useTaskActions";
import type { useTasks } from "./useTasks";

export type TaskModal =
  | { kind: "create"; title: string }
  | { kind: "edit"; task: TaskDetail }
  | { kind: "archive"; task: TaskDetail }
  | { kind: "status"; status: OccurrenceStatus; task: TaskDetail };

function sessionsNote(count: number) {
  return `Esta tarefa tem ${count} sessão(ões) futura(s) ou em andamento. Elas permanecerão intactas.`;
}

export function TaskDialogs({
  actions,
  state,
  timezone,
}: {
  actions: ReturnType<typeof useTaskActions>;
  state: ReturnType<typeof useTasks>;
  timezone: string;
}) {
  const { modal, close: onClose } = actions;
  if (!modal) return null;
  if (modal.kind === "create" || modal.kind === "edit")
    return (
      <TaskForm
        key={
          modal.kind === "edit"
            ? `${modal.task.id}:${modal.task.version}`
            : "new"
        }
        task={modal.kind === "edit" ? modal.task : undefined}
        initialTitle={modal.kind === "create" ? modal.title : undefined}
        timezone={timezone}
        pending={state.pending}
        error={state.error}
        onSave={actions.save}
        onUseLatest={actions.useLatest}
        onCancel={onClose}
      />
    );
  const { task } = modal;
  // A reviewed confirmation is a new question, with the focus back on it.
  const review = JSON.stringify([
    task.version,
    task.occurrence?.version,
    task.futureSessions,
  ]);
  if (modal.kind === "archive")
    return (
      <Modal
        key={review}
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
          {task.recurrence &&
            " Nenhuma data nova é criada enquanto ela estiver arquivada."}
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
          {state.stale ? (
            <Button busy={state.pending} onClick={() => void actions.review()}>
              Atualizar revisão
            </Button>
          ) : (
            <Button
              busy={state.pending}
              onClick={() => void actions.archive(task)}
            >
              Arquivar tarefa
            </Button>
          )}
        </div>
      </Modal>
    );
  const cancelling = modal.status === "CANCELLED";
  const recurring = task.recurrence !== null;
  return (
    <Modal
      key={review}
      title={`${cancelling ? "Cancelar" : "Concluir"} ${occurrenceTitle(task)}?`}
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
            {recurring
              ? "Só esta data é cancelada; as outras continuam. Ela fica no filtro Cancelada e pode ser reaberta."
              : "A tarefa continua na lista como cancelada, com o checklist preservado, e pode ser reaberta."}
          </p>
        )}
        {task.futureSessions > 0 && <p>{sessionsNote(task.futureSessions)}</p>}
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
        {state.stale ? (
          <Button busy={state.pending} onClick={() => void actions.review()}>
            Atualizar revisão
          </Button>
        ) : (
          <Button
            busy={state.pending}
            onClick={() => void actions.confirmStatus(task, modal.status)}
          >
            {cancelling
              ? recurring
                ? "Cancelar esta data"
                : "Cancelar tarefa"
              : "Concluir tarefa"}
          </Button>
        )}
      </div>
    </Modal>
  );
}
