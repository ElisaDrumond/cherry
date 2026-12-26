import { Button } from "../../../shared/ui/Button";
import { Modal } from "../../../shared/ui/Modal";
import { Snackbar } from "../../../shared/ui/Snackbar";
import { PROJECT_STATUSES, STATUS_LABELS } from "../projects/projects-api";
import type { ProjectStatus } from "../projects/projects-api";
import { ActionPlanForm } from "./ActionPlanForm";
import { Period } from "./ActionPlanPeriod";
import type { ActionPlanDetail, ActionPlanFields } from "./action-plans-api";
import type { useActionPlans } from "./useActionPlans";

export type PlanModal =
  | { kind: "create" }
  | {
      kind: "view" | "edit" | "archive" | "restore" | "delete";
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
  save: (fields: ActionPlanFields) => Promise<void>;
  transition: () => Promise<void>;
}) {
  return (
    <>
      {modal && (modal.kind === "create" || modal.kind === "edit") && (
        <Modal
          title={modal.kind === "create" ? "Novo plano" : "Editar plano"}
          titleId="plan-form-title"
          pending={state.pending}
          onCancel={close}
        >
          {readOnly ? (
            <>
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
            </>
          ) : (
            <ActionPlanForm
              key={modal.kind === "edit" ? modal.plan.id : "new"}
              plan={modal.kind === "edit" ? modal.plan : undefined}
              timezone={timezone}
              pending={state.pending}
              error={state.error}
              onDismissError={state.clearError}
              onSave={(fields) => void save(fields)}
              onCancel={close}
            />
          )}
        </Modal>
      )}
      {modal?.kind === "delete" && (
        <Modal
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
            <Button
              busy={state.pending}
              disabled={readOnly}
              onClick={() => void transition()}
            >
              Excluir plano
            </Button>
          </div>
        </Modal>
      )}
      {modal?.kind === "view" && (
        <Modal
          title={modal.plan.title}
          titleId="plan-detail-title"
          pending={state.pending}
          onCancel={close}
        >
          <span
            className="cherry-project-status"
            data-status={modal.plan.status}
          >
            {STATUS_LABELS[modal.plan.status]}
          </span>
          <p className="cherry-muted">
            <Period plan={modal.plan} />
          </p>
          {modal.plan.description && (
            <p className="cherry-project-copy">{modal.plan.description}</p>
          )}
          <div className="cherry-modal-actions">
            <Button
              data-dialog-initial-focus
              variant="secondary"
              onClick={close}
            >
              Fechar
            </Button>
            {!readOnly && (
              <Button
                onClick={() => {
                  state.clearError();
                  setModal({ kind: "edit", plan: modal.plan });
                }}
              >
                Editar plano
              </Button>
            )}
          </div>
        </Modal>
      )}
      {modal && (modal.kind === "archive" || modal.kind === "restore") && (
        <Modal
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
            <div className="cherry-area-field">
              <label htmlFor="restore-plan-status">Status</label>
              <select
                id="restore-plan-status"
                className="cherry-input"
                disabled={state.pending || readOnly}
                value={restoreStatus}
                onChange={(event) => {
                  setRestoreStatus(
                    PROJECT_STATUSES.find(
                      (value) =>
                        value === event.target.value && value !== "ARCHIVED",
                    ) ?? "",
                  );
                }}
              >
                <option value="">Selecione</option>
                {PROJECT_STATUSES.filter((value) => value !== "ARCHIVED").map(
                  (value) => (
                    <option key={value} value={value}>
                      {STATUS_LABELS[value]}
                    </option>
                  ),
                )}
              </select>
            </div>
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
            {modal.kind === "archive" && (
              <Button
                variant="secondary"
                disabled={state.pending || readOnly}
                onClick={() => {
                  void state.loadForAction(modal.plan.id).then((plan) => {
                    if (plan)
                      setModal({
                        kind:
                          plan.status === "ARCHIVED" ? "restore" : "archive",
                        plan,
                      });
                  });
                }}
              >
                Atualizar revisão
              </Button>
            )}
            <Button
              busy={state.pending}
              disabled={
                readOnly || (modal.kind === "restore" && !restoreStatus)
              }
              onClick={() => void transition()}
            >
              {modal.kind === "archive" ? "Arquivar plano" : "Restaurar plano"}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
