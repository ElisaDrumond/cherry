import { useEffect, useRef, useState } from "react";
import { Button } from "../../../shared/ui/Button";
import { Snackbar } from "../../../shared/ui/Snackbar";
import type { ActionPlanDetail } from "../action-plans/action-plans-api";
import { ProjectActionsMenu } from "./ProjectActionsMenu";
import type { Project, ProjectFields, ProjectStatus } from "./projects-api";
import { useProjects } from "./useProjects";
import { ProjectsToolbar } from "./ProjectsToolbar";
import { ProjectsList } from "./ProjectsList";
import { ProjectDetailView } from "./ProjectDetail";
import { ProjectDialogs } from "./ProjectDialogs";
import type { ProjectModal } from "./ProjectDialogs";

export function ProjectsPanel({
  timezone,
  onSessionEnded,
  onNotice,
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
  const [openPlan, setOpenPlan] = useState<ActionPlanDetail | null>(null);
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
  }, [modal, openPlan, state.pending, state.loading, state.detailLoading]);

  function openModal(value: ProjectModal, source: string) {
    state.clearError();
    focusTarget.current = source;
    setRestoreStatus("");
    setConfirmation("");
    setModal(value);
  }

  async function openAction(
    project: Project,
    kind: "edit" | "archive" | "restore" | "delete",
  ) {
    const latest = await state.loadForAction(project.id);
    if (latest)
      openModal(
        { kind, project: latest },
        `project-menu-trigger-${project.id}`,
      );
  }

  function actions(project: Project) {
    return (
      <ProjectActionsMenu
        project={project}
        disabled={disabled}
        onEdit={() => void openAction(project, "edit")}
        onArchive={() =>
          void openAction(
            project,
            project.status === "ARCHIVED" ? "restore" : "archive",
          )
        }
        onDelete={() => void openAction(project, "delete")}
      />
    );
  }

  function closeModal() {
    setModal(null);
  }

  // Editing the open plan keeps the screen; entering or leaving moves focus.
  function showPlan(plan: ActionPlanDetail | null) {
    if (plan?.id !== openPlan?.id) {
      focusTarget.current = plan
        ? "planning-projects-title"
        : `plan-open-${openPlan?.id}`;
      window.scrollTo(0, 0);
    }
    setOpenPlan(plan);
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

  // Reloading unmounts the plans, so keyboard focus returns to the title.
  function reloadStaleProject() {
    focusTarget.current = "planning-projects-title";
    state.reload();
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
      className={`cherry-stack cherry-projects${isDetail ? " cherry-projects--detail" : ""}`}
      aria-labelledby="planning-projects-title"
    >
      {isDetail && (
        <button
          type="button"
          className="cherry-project-back"
          disabled={state.pending}
          onClick={openPlan ? () => showPlan(null) : back}
        >
          ← {openPlan ? (detail?.title ?? "Projeto") : "Projetos"}
        </button>
      )}
      <div className="cherry-account-header">
        <div>
          {!isDetail && (
            <p className="cherry-eyebrow cherry-muted">Planejamento</p>
          )}
          <h1
            ref={title}
            id="planning-projects-title"
            tabIndex={-1}
            className="cherry-heading"
          >
            {isDetail
              ? (openPlan?.title ?? detail?.title ?? "Projeto")
              : "Projetos"}
          </h1>
          {!isDetail && (
            <p className="cherry-muted">Organize o que deseja realizar.</p>
          )}
        </div>
        {!isDetail && (
          <div className="cherry-project-header-actions">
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
      </div>

      {!modal && state.error && (
        <Snackbar
          tone="error"
          message={state.error}
          onDismiss={state.clearError}
        />
      )}

      {isDetail ? (
        <ProjectDetailView
          state={state}
          timezone={timezone}
          busy={state.pending || modal !== null}
          onSessionEnded={onSessionEnded}
          onNotice={onNotice}
          onProjectStale={reloadStaleProject}
          openPlan={openPlan}
          setOpenPlan={showPlan}
          actions={actions}
        />
      ) : (
        <>
          <ProjectsToolbar state={state} view={view} setView={setView} />

          <ProjectsList
            state={state}
            view={view}
            disabled={disabled}
            selectProject={selectProject}
            actions={actions}
          />
        </>
      )}

      <ProjectDialogs
        modal={modal}
        state={state}
        timezone={timezone}
        confirmation={confirmation}
        setConfirmation={setConfirmation}
        restoreStatus={restoreStatus}
        setRestoreStatus={setRestoreStatus}
        closeModal={closeModal}
        save={save}
        transition={transition}
      />
    </section>
  );
}
