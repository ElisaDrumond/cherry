import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BackLink } from "../../../shared/ui/BackLink";
import { Button } from "../../../shared/ui/Button";
import { Snackbar } from "../../../shared/ui/Snackbar";
import type { ActionPlanDetail } from "../action-plans/action-plans-api";
import { ProjectActionsMenu } from "./ProjectActionsMenu";
import type {
  Project,
  ProjectDetail,
  ProjectFields,
  ProjectStatus,
} from "./projects-api";
import { useProjects } from "./useProjects";
import { ProjectsToolbar } from "./ProjectsToolbar";
import { ProjectsList } from "./ProjectsList";
import { ProjectDetailView } from "./ProjectDetail";
import { ProjectDialogs } from "./ProjectDialogs";
import type { ProjectModal } from "./ProjectDialogs";

export function ProjectsPanel({
  timezone,
  projectId,
  initialArea,
  onOpenProject,
  onSessionEnded,
  onNotice,
  onChanged,
}: {
  timezone: string;
  projectId: string | null;
  initialArea?: string;
  onOpenProject: (id: string | null) => void;
  onSessionEnded: () => void;
  onNotice: (message: string) => void;
  onChanged: () => void;
}) {
  const state = useProjects(
    projectId,
    onSessionEnded,
    onNotice,
    onChanged,
    initialArea,
  );
  const [view, setView] = useState<"cards" | "list">("list");
  const [modal, setModal] = useState<ProjectModal | null>(null);
  const [restoreStatus, setRestoreStatus] = useState<ProjectStatus | "">("");
  const [confirmation, setConfirmation] = useState("");
  const [openPlan, setOpenPlan] = useState<ActionPlanDetail | null>(null);
  const [planActionsSlot, setPlanActionsSlot] = useState<HTMLElement | null>(
    null,
  );
  const [shownId, setShownId] = useState(projectId);
  // The sidebar may switch projects; nothing of the previous one may remain.
  if (shownId !== projectId) {
    setShownId(projectId);
    setOpenPlan(null);
    setModal(null);
  }
  const currentId = useRef(projectId);
  const openedFromList = useRef<{ id: string; scrollY: number } | null>(null);
  const restoredScroll = useRef<number | null>(null);
  useEffect(() => {
    currentId.current = projectId;
    // Arriving from the sidebar forgets the position saved by the list.
    if (projectId) {
      restoredScroll.current = null;
      if (openedFromList.current?.id !== projectId)
        openedFromList.current = null;
    }
  }, [projectId]);
  const title = useRef<HTMLHeadingElement>(null);
  const focusTarget = useRef<string | null>(null);
  const disabled = state.pending || state.loading || modal !== null;

  // Before paint: a late effect could consume the target of the next action.
  useLayoutEffect(() => {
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
    const scrollY = restoredScroll.current;
    restoredScroll.current = null;
    const options = { preventScroll: scrollY !== null };
    if (target instanceof HTMLButtonElement && !target.disabled)
      target.focus(options);
    else title.current?.focus(options);
    if (scrollY !== null) window.scrollTo(0, scrollY);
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
    if (latest && currentId.current === projectId)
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

  // Editing the open plan keeps the screen. Entering focuses the title; the
  // plan list answers for the way back, once it is loaded.
  function showPlan(plan: ActionPlanDetail | null) {
    if (plan?.id !== openPlan?.id) {
      focusTarget.current = plan ? "planning-projects-title" : null;
      window.scrollTo(0, 0);
    }
    setOpenPlan(plan);
  }

  function selectProject(id: string) {
    openedFromList.current = { id, scrollY: window.scrollY };
    focusTarget.current = "planning-projects-title";
    onOpenProject(id);
    window.scrollTo(0, 0);
  }

  function back() {
    focusTarget.current = `project-open-${projectId}`;
    restoredScroll.current = openedFromList.current?.scrollY ?? 0;
    onOpenProject(null);
  }

  // Reloading unmounts the plans, so keyboard focus returns to the title.
  function reloadStaleProject() {
    focusTarget.current = "planning-projects-title";
    state.reload();
  }

  async function save(fields: ProjectFields, project?: ProjectDetail) {
    const result = await state.save(fields, project);
    if (result.kind === "saved") closeModal();
    return result;
  }

  async function remove() {
    if (modal?.kind !== "delete") return;
    if (await state.remove(modal.project, confirmation)) {
      closeModal();
      onOpenProject(null);
    }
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
  const isDetail = projectId !== null;

  return (
    <section
      id="planning-projects"
      className={`cherry-stack cherry-projects${isDetail ? " cherry-projects--detail" : ""}`}
      aria-labelledby="planning-projects-title"
    >
      {isDetail && (
        <BackLink
          label={`Voltar para ${openPlan ? (detail?.title ?? "Projeto") : "Projetos"}`}
          disabled={state.pending}
          onClick={openPlan ? () => showPlan(null) : back}
        />
      )}
      <div className="cherry-page-head">
        <div>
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
          <Button
            id="new-project-button"
            disabled={disabled || Boolean(state.loadError)}
            onClick={() => openModal({ kind: "create" }, "new-project-button")}
          >
            Novo projeto
          </Button>
        )}
        {detail && !openPlan && actions(detail)}
        {openPlan && <div ref={setPlanActionsSlot} />}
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
          planActionsSlot={planActionsSlot}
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
        setModal={setModal}
        save={save}
        transition={transition}
        remove={remove}
      />
    </section>
  );
}
