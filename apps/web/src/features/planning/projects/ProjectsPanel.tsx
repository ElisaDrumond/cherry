import { useEffect, useRef, useState } from "react";
import { Button } from "../../../shared/ui/Button";
import { Modal } from "../../../shared/ui/Modal";
import { Snackbar } from "../../../shared/ui/Snackbar";
import { ProjectForm } from "./ProjectForm";
import { ProjectPriorityTag } from "./ProjectPriority";
import {
  formatProjectDate,
  PROJECT_STATUSES,
  STATUS_LABELS,
} from "./projects-api";
import type {
  Project,
  ProjectDetail,
  ProjectFields,
  ProjectFilter,
  ProjectStatus,
} from "./projects-api";
import { useProjects } from "./useProjects";

type ProjectModal =
  | { kind: "create" }
  | { kind: "edit"; project: ProjectDetail }
  | { kind: "archive"; project: ProjectDetail }
  | { kind: "restore"; project: ProjectDetail }
  | { kind: "delete"; project: ProjectDetail };

function ProjectMetadata({ project }: { project: Project }) {
  return (
    <dl className="cherry-project-metadata">
      <div>
        <dt>Área</dt>
        <dd>
          {project.area?.name ?? "Sem área"}
          {project.area?.archivedAt ? " (arquivada)" : ""}
        </dd>
      </div>
      <div>
        <dt>Início previsto</dt>
        <dd>{formatProjectDate(project.startDate)}</dd>
      </div>
      <div>
        <dt>Término previsto</dt>
        <dd>{formatProjectDate(project.dueDate)}</dd>
      </div>
      {project.priority && (
        <div>
          <dt>Prioridade</dt>
          <dd>
            <ProjectPriorityTag value={project.priority} />
          </dd>
        </div>
      )}
    </dl>
  );
}

function ProjectStatusLabel({ project }: { project: Project }) {
  return (
    <span className="cherry-project-status" data-status={project.status}>
      {STATUS_LABELS[project.status]}
    </span>
  );
}

function ProjectCard({
  project,
  onOpen,
}: {
  project: Project;
  onOpen: () => void;
}) {
  return (
    <article className="cherry-project-card">
      <div className="cherry-project-card-header">
        <h2 className="cherry-project-name">
          <span
            aria-hidden="true"
            className="cherry-area-marker"
            style={{ backgroundColor: project.effectiveColor ?? undefined }}
          />
          <button
            id={`project-open-${project.id}`}
            type="button"
            aria-label={`Ver projeto ${project.title}`}
            onClick={onOpen}
          >
            {project.title}
          </button>
        </h2>
        <ProjectStatusLabel project={project} />
      </div>
      {project.objective && (
        <p className="cherry-project-objective">{project.objective}</p>
      )}
      <ProjectMetadata project={project} />
    </article>
  );
}

export function ProjectsPanel({
  timezone,
  onSessionEnded,
  onNotice,
  onManageAreas,
}: {
  timezone: string;
  onSessionEnded: () => void;
  onNotice: (message: string) => void;
  onManageAreas: () => void;
}) {
  const state = useProjects(onSessionEnded, onNotice);
  const [view, setView] = useState<"cards" | "list">("cards");
  const [modal, setModal] = useState<ProjectModal | null>(null);
  const [restoreStatus, setRestoreStatus] = useState<ProjectStatus | "">("");
  const [confirmation, setConfirmation] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const focusTarget = useRef<string | null>(null);
  const disabled = state.pending || state.loading || modal !== null;

  useEffect(() => {
    if (
      modal ||
      state.pending ||
      state.loading ||
      state.detailLoading ||
      !focusTarget.current
    )
      return;
    const target = document.getElementById(focusTarget.current);
    focusTarget.current = null;
    if (target instanceof HTMLButtonElement && !target.disabled) target.focus();
    else title.current?.focus();
  }, [modal, state.pending, state.loading, state.detailLoading]);

  function openModal(value: ProjectModal, source: string) {
    state.clearError();
    focusTarget.current = source;
    setRestoreStatus("");
    setConfirmation("");
    setModal(value);
  }

  function closeModal() {
    setModal(null);
  }

  function selectProject(id: string) {
    focusTarget.current = "planning-projects-title";
    state.select(id);
    window.scrollTo(0, 0);
  }

  function back() {
    focusTarget.current = `project-open-${state.selectedId}`;
    state.select(null);
    window.scrollTo(0, 0);
  }

  async function save(fields: ProjectFields) {
    if (
      await state.save(
        fields,
        modal?.kind === "edit" ? modal.project : undefined,
      )
    )
      closeModal();
  }

  async function transition() {
    if (!modal) return;
    if (modal.kind === "archive") {
      if (
        await state.transition(modal.project, {
          status: "ARCHIVED",
          expectedFutureSessions: modal.project.futureSessions,
        })
      )
        closeModal();
    }
    if (
      modal.kind === "restore" &&
      restoreStatus &&
      restoreStatus !== "ARCHIVED"
    ) {
      if (await state.transition(modal.project, { status: restoreStatus }))
        closeModal();
    }
  }

  const detail = state.detail;
  const isDetail = state.selectedId !== null;

  return (
    <section
      id="planning-projects"
      className="cherry-stack cherry-projects"
      aria-labelledby="planning-projects-title"
    >
      <div className="cherry-account-header">
        <div>
          <p className="cherry-eyebrow cherry-muted">Planejamento</p>
          <h1
            ref={title}
            id="planning-projects-title"
            tabIndex={-1}
            className="cherry-heading"
          >
            {isDetail ? (detail?.title ?? "Projeto") : "Projetos"}
          </h1>
          {!isDetail && (
            <p className="cherry-muted">Organize o que deseja realizar.</p>
          )}
        </div>
        {!isDetail && (
          <div className="cherry-project-header-actions">
            <Button variant="secondary" onClick={onManageAreas}>
              Gerenciar áreas
            </Button>
            <Button
              id="new-project-button"
              disabled={disabled || Boolean(state.loadError)}
              onClick={() =>
                openModal({ kind: "create" }, "new-project-button")
              }
            >
              Novo projeto
            </Button>
          </div>
        )}
        {isDetail && (
          <Button variant="secondary" disabled={state.pending} onClick={back}>
            Voltar a projetos
          </Button>
        )}
      </div>

      {!modal && state.error && (
        <Snackbar
          tone="error"
          message={state.error}
          onDismiss={state.clearError}
        />
      )}

      {isDetail ? (
        <div className="cherry-stack" aria-busy={state.detailLoading}>
          {state.detailLoading && <p role="status">Carregando projeto…</p>}
          {state.detailError && (
            <div className="cherry-area-field">
              <p role="alert" className="cherry-muted">
                {state.detailError}
              </p>
              <Button variant="secondary" onClick={state.reload}>
                Tentar novamente
              </Button>
            </div>
          )}
          {detail && (
            <>
              <div className="cherry-project-detail">
                <div className="cherry-project-card-header">
                  <div className="cherry-project-name">
                    <span
                      aria-hidden="true"
                      className="cherry-area-marker"
                      style={{
                        backgroundColor: detail.effectiveColor ?? undefined,
                      }}
                    />
                    <ProjectStatusLabel project={detail} />
                  </div>
                  <div className="cherry-project-header-actions">
                    <Button
                      id="edit-project-button"
                      variant="secondary"
                      disabled={disabled}
                      onClick={() =>
                        openModal(
                          { kind: "edit", project: detail },
                          "edit-project-button",
                        )
                      }
                    >
                      Editar
                    </Button>
                    {detail.status === "ARCHIVED" ? (
                      <Button
                        id="restore-project-button"
                        variant="secondary"
                        disabled={disabled}
                        onClick={() =>
                          openModal(
                            { kind: "restore", project: detail },
                            "restore-project-button",
                          )
                        }
                      >
                        Restaurar
                      </Button>
                    ) : (
                      <Button
                        id="archive-project-button"
                        variant="secondary"
                        disabled={disabled}
                        onClick={() =>
                          openModal(
                            { kind: "archive", project: detail },
                            "archive-project-button",
                          )
                        }
                      >
                        Arquivar
                      </Button>
                    )}
                    <Button
                      id="delete-project-button"
                      variant="secondary"
                      disabled={disabled}
                      onClick={() =>
                        openModal(
                          { kind: "delete", project: detail },
                          "delete-project-button",
                        )
                      }
                    >
                      Excluir
                    </Button>
                  </div>
                </div>
                <ProjectMetadata project={detail} />
              </div>
              {detail.objective && (
                <div className="cherry-project-detail">
                  <h2 className="cherry-subheading">Objetivo</h2>
                  <p className="cherry-project-copy">{detail.objective}</p>
                </div>
              )}
              {detail.description && (
                <div className="cherry-project-detail">
                  <h2 className="cherry-subheading">Descrição</h2>
                  <p className="cherry-project-copy">{detail.description}</p>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <>
          <div className="cherry-project-toolbar">
            <div className="cherry-area-field">
              <label htmlFor="project-filter-area">Área</label>
              <select
                id="project-filter-area"
                className="cherry-input"
                value={state.area}
                disabled={state.pending}
                onChange={(event) => state.changeArea(event.target.value)}
              >
                <option value="all">Todas as áreas</option>
                <option value="none">Sem área</option>
                {state.areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                    {area.archivedAt ? " (arquivada)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="cherry-area-field">
              <label htmlFor="project-filter-status">Status</label>
              <select
                id="project-filter-status"
                className="cherry-input"
                value={state.status}
                disabled={state.pending}
                onChange={(event) =>
                  state.changeStatus(event.target.value as ProjectFilter)
                }
              >
                <option value="current">Não arquivados</option>
                <option value="all">Todos os projetos</option>
                {PROJECT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>
            <div
              className="cherry-project-view"
              role="group"
              aria-label="Visualização de projetos"
            >
              <button
                type="button"
                aria-pressed={view === "cards"}
                onClick={() => setView("cards")}
              >
                Cards
              </button>
              <button
                type="button"
                aria-pressed={view === "list"}
                onClick={() => setView("list")}
              >
                Lista
              </button>
            </div>
          </div>

          <div aria-busy={state.loading}>
            {state.loading && <p role="status">Carregando projetos…</p>}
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
              <p className="cherry-muted">Nenhum projeto por aqui ainda.</p>
            )}
            <div className="cherry-project-grid" data-view={view}>
              {state.page?.items.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  onOpen={() => selectProject(project.id)}
                />
              ))}
            </div>
          </div>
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
        </>
      )}

      {modal && (modal.kind === "create" || modal.kind === "edit") && (
        <Modal
          title={modal.kind === "create" ? "Novo projeto" : "Editar projeto"}
          titleId="project-form-title"
          pending={state.pending}
          onCancel={closeModal}
        >
          <ProjectForm
            timezone={timezone}
            project={modal.kind === "edit" ? modal.project : undefined}
            areas={state.areas}
            pending={state.pending}
            error={state.error}
            onDismissError={state.clearError}
            onSave={(fields) => void save(fields)}
            onCancel={closeModal}
          />
        </Modal>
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
              disabled={confirmation !== modal.project.title}
              onClick={() => {
                void state
                  .remove(modal.project, confirmation)
                  .then((removed) => {
                    if (removed) closeModal();
                  });
              }}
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
            <div className="cherry-area-field">
              <label htmlFor="restore-project-status">Status</label>
              <select
                id="restore-project-status"
                className="cherry-input"
                value={restoreStatus}
                disabled={state.pending}
                onChange={(event) =>
                  setRestoreStatus(event.target.value as ProjectStatus | "")
                }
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
    </section>
  );
}
