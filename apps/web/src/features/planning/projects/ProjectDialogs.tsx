import { Button } from "../../../shared/ui/Button";
import { Modal } from "../../../shared/ui/Modal";
import { Snackbar } from "../../../shared/ui/Snackbar";
import { ProjectForm } from "./ProjectForm";
import { OPEN_STATUSES } from "./projects-api";
import type {
  ProjectDetail,
  ProjectFields,
  ProjectStatus,
} from "./projects-api";
import { StatusChips } from "./StatusChips";
import type { useProjects } from "./useProjects";

export type ProjectModal =
  | { kind: "create" }
  | { kind: "edit"; project: ProjectDetail }
  | { kind: "archive"; project: ProjectDetail }
  | { kind: "restore"; project: ProjectDetail }
  | { kind: "delete"; project: ProjectDetail };

export function ProjectDialogs({
  modal,
  state,
  timezone,
  confirmation,
  setConfirmation,
  restoreStatus,
  setRestoreStatus,
  closeModal,
  save,
  transition,
  remove,
}: {
  modal: ProjectModal | null;
  state: ReturnType<typeof useProjects>;
  timezone: string;
  confirmation: string;
  setConfirmation: (value: string) => void;
  restoreStatus: ProjectStatus | "";
  setRestoreStatus: (value: ProjectStatus | "") => void;
  closeModal: () => void;
  save: (fields: ProjectFields) => Promise<void>;
  transition: () => Promise<void>;
  remove: () => Promise<void>;
}) {
  return (
    <>
      {modal && (modal.kind === "create" || modal.kind === "edit") && (
        <ProjectForm
          timezone={timezone}
          project={modal.kind === "edit" ? modal.project : undefined}
          areas={state.areas}
          pending={state.pending}
          error={state.error}
          onSave={(fields) => void save(fields)}
          onCancel={closeModal}
        />
      )}

      {modal?.kind === "delete" && (
        <Modal
          title="Excluir projeto?"
          titleId="project-delete-title"
          descriptionId="project-delete-description"
          pending={state.pending}
          onCancel={closeModal}
        >
          <Snackbar
            tone="error"
            message={state.error}
            onDismiss={state.clearError}
          />
          <p id="project-delete-description">
            O projeto {modal.project.title} e todos os registros vinculados
            serão excluídos permanentemente. Essa ação não poderá ser desfeita.
          </p>
          {modal.project.linkedPlans > 0 && (
            <>
              <label htmlFor="project-delete-confirmation">
                Digite {modal.project.title} para confirmar.
              </label>
              <input
                id="project-delete-confirmation"
                className="cherry-input"
                value={confirmation}
                disabled={state.pending}
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </>
          )}
          <div className="cherry-modal-actions">
            <Button
              data-dialog-initial-focus
              variant="secondary"
              disabled={state.pending}
              onClick={closeModal}
            >
              Cancelar
            </Button>
            <Button
              busy={state.pending}
              disabled={
                modal.project.linkedPlans > 0 &&
                confirmation !== modal.project.title
              }
              onClick={() => void remove()}
            >
              Excluir projeto
            </Button>
          </div>
        </Modal>
      )}

      {modal && (modal.kind === "archive" || modal.kind === "restore") && (
        <Modal
          title={`${modal.kind === "archive" ? "Arquivar" : "Restaurar"} ${modal.project.title}?`}
          titleId="project-transition-title"
          descriptionId="project-transition-description"
          pending={state.pending}
          onCancel={closeModal}
        >
          <Snackbar
            tone="error"
            message={state.error}
            onDismiss={state.clearError}
          />
          <p id="project-transition-description">
            {modal.kind === "archive"
              ? modal.project.futureSessions > 0
                ? `Este projeto tem ${modal.project.futureSessions} sessão(ões) futura(s) ou em andamento. Ao arquivar, elas permanecerão intactas, assim como o histórico do projeto.`
                : "O projeto sai da visão principal, sem perder o histórico."
              : "Escolha o estado para o qual o projeto deve retornar."}
          </p>
          {modal.kind === "restore" && (
            <StatusChips
              name="restore-project-status"
              statuses={OPEN_STATUSES}
              value={restoreStatus}
              disabled={state.pending}
              onChange={setRestoreStatus}
            />
          )}
          <div className="cherry-modal-actions">
            <Button
              data-dialog-initial-focus
              variant="secondary"
              disabled={state.pending}
              onClick={closeModal}
            >
              Cancelar
            </Button>
            <Button
              busy={state.pending}
              disabled={modal.kind === "restore" && !restoreStatus}
              onClick={() => void transition()}
            >
              {modal.kind === "archive"
                ? "Arquivar projeto"
                : "Restaurar projeto"}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
