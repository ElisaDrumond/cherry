import { Button } from "../../../shared/ui/Button";
import { Modal } from "../../../shared/ui/Modal";
import { Snackbar } from "../../../shared/ui/Snackbar";
import { OPEN_STATUSES } from "../projects/projects-api";
import type { ProjectStatus } from "../projects/projects-api";
import { StatusChips } from "../projects/StatusChips";
import { ActionPlanForm } from "./ActionPlanForm";
import type { SaveResult } from "../edit-conflict";
import type { ActionPlanDetail, ActionPlanFields } from "./action-plans-api";
import type { useActionPlans } from "./useActionPlans";

export type PlanModal =
  | { kind: "create" }
  | {
      kind: "edit" | "archive" | "restore" | "delete";
      plan: ActionPlanDetail;
    };

export function ActionPlanDialogs({
  modal,
  setModal,
  restoreStatus,
  setRestoreStatus,
  state,
  readOnly,
  timezone,
  close,
  save,
  transition,
}: {
  modal: PlanModal | null;
  setModal: (modal: PlanModal | null) => void;
  restoreStatus: ProjectStatus | "";
  setRestoreStatus: (status: ProjectStatus | "") => void;
  state: ReturnType<typeof useActionPlans>;
  readOnly: boolean;
  timezone: string;
  close: () => void;
  save: (
    fields: ActionPlanFields,
    plan?: ActionPlanDetail,
  ) => Promise<SaveResult<ActionPlanDetail>>;
  transition: () => Promise<void>;
}) {
  // After a 409: the same question again, about what is there now.
  async function review() {
    if (!modal || modal.kind === "create") return;
    const plan = await state.loadForAction(modal.plan.id);
    if (!plan) return;
    setModal({
      kind:
        modal.kind === "delete"
          ? "delete"
          : plan.status === "ARCHIVED"
            ? "restore"
            : "archive",
      plan,
    });
  }
  const refresh = (
    <Button busy={state.pending} onClick={() => void review()}>
      Atualizar revisão
    </Button>
  );
  // A reviewed confirmation is a new question, with the focus back on it.
  const key =
    modal && modal.kind !== "create"
      ? `${modal.plan.id}:${modal.plan.version}:${modal.plan.futureSessions}`
      : "new";
  return (
    <>
      {modal &&
        (modal.kind === "create" || modal.kind === "edit") &&
        (readOnly ? (
          <Modal
            title={modal.kind === "create" ? "Novo plano" : "Editar plano"}
            titleId="plan-form-title"
            pending={state.pending}
            onCancel={close}
          >
            <p>
              O projeto foi arquivado. Restaure-o antes de salvar alterações.
            </p>
            <Button
              variant="secondary"
              disabled={state.pending}
              onClick={close}
            >
              Fechar
            </Button>
          </Modal>
        ) : (
          <ActionPlanForm
            key={key}
            plan={modal.kind === "edit" ? modal.plan : undefined}
            timezone={timezone}
            pending={state.pending}
            error={state.error}
            onSave={save}
            onUseLatest={(plan) => setModal({ kind: "edit", plan })}
            onCancel={close}
          />
        ))}
      {modal?.kind === "delete" && (
        <Modal
          key={key}
          title={`Excluir ${modal.plan.title}?`}
          titleId="plan-delete-title"
          pending={state.pending}
          onCancel={close}
        >
          <Snackbar
            tone="error"
            message={state.error}
            onDismiss={state.clearError}
          />
          <p>
            Esta ação é definitiva. Planos com tarefas vinculadas não podem ser
            excluídos; arquive-os para preservar o histórico.
          </p>
          <div className="cherry-modal-actions">
            <Button
              data-dialog-initial-focus
              variant="secondary"
              disabled={state.pending}
              onClick={close}
            >
              Cancelar
            </Button>
            {state.stale ? (
              refresh
            ) : (
              <Button
                busy={state.pending}
                disabled={readOnly}
                onClick={() => void transition()}
              >
                Excluir plano
              </Button>
            )}
          </div>
        </Modal>
      )}
      {modal && (modal.kind === "archive" || modal.kind === "restore") && (
        <Modal
          key={key}
          title={`${modal.kind === "archive" ? "Arquivar" : "Restaurar"} ${modal.plan.title}?`}
          titleId="plan-transition-title"
          descriptionId="plan-transition-description"
          pending={state.pending}
          onCancel={close}
        >
          <Snackbar
            tone="error"
            message={state.error}
            onDismiss={state.clearError}
          />
          <p id="plan-transition-description">
            {modal.kind === "archive"
              ? modal.plan.futureSessions > 0
                ? `Este plano tem ${modal.plan.futureSessions} sessão(ões) futura(s) ou em andamento. Elas permanecerão intactas, assim como os registros vinculados.`
                : "O plano sai da lista principal, sem perder o histórico ou alterar os registros vinculados."
              : "Escolha explicitamente o status para o qual o plano deve retornar. Ele será colocado no final da lista."}
          </p>
          {readOnly && (
            <p role="alert">
              O projeto está arquivado. Restaure-o antes de alterar planos.
            </p>
          )}
          {modal.kind === "restore" && (
            <StatusChips
              name="restore-plan-status"
              statuses={OPEN_STATUSES}
              value={restoreStatus}
              disabled={state.pending || readOnly}
              onChange={setRestoreStatus}
            />
          )}
          <div className="cherry-modal-actions">
            <Button
              data-dialog-initial-focus
              variant="secondary"
              disabled={state.pending}
              onClick={close}
            >
              Cancelar
            </Button>
            {state.stale ? (
              refresh
            ) : (
              <Button
                busy={state.pending}
                disabled={
                  readOnly || (modal.kind === "restore" && !restoreStatus)
                }
                onClick={() => void transition()}
              >
                {modal.kind === "archive"
                  ? "Arquivar plano"
                  : "Restaurar plano"}
              </Button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
