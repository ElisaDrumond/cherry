import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "../../../shared/ui/Button";
import { Snackbar } from "../../../shared/ui/Snackbar";
import type { ProjectDetail, ProjectStatus } from "../projects/projects-api";
import { PlanningActionsMenu } from "../PlanningActionsMenu";
import type {
  ActionPlan,
  ActionPlanDetail,
  ActionPlanFields,
} from "./action-plans-api";
import { ActionPlanScreen } from "./ActionPlanScreen";
import { TasksSection } from "../tasks/TasksSection";
import { useActionPlans } from "./useActionPlans";
import { usePlanDisclosure } from "./usePlanDisclosure";
import { ActionPlansList } from "./ActionPlansList";
import { ActionPlanDialogs } from "./ActionPlanDialogs";
import type { PlanModal } from "./ActionPlanDialogs";

export function ActionPlansSection({
  project,
  timezone,
  busy,
  onSessionEnded,
  onNotice,
  refreshProject,
  onProjectStale,
  openPlan,
  setOpenPlan,
  actionsSlot,
}: {
  project: ProjectDetail;
  timezone: string;
  busy: boolean;
  onSessionEnded: () => void;
  onNotice: (message: string) => void;
  refreshProject: () => Promise<ProjectDetail | null>;
  onProjectStale: () => void;
  openPlan: ActionPlanDetail | null;
  setOpenPlan: (plan: ActionPlanDetail | null) => void;
  actionsSlot: HTMLElement | null;
}) {
  const state = useActionPlans(
    project.id,
    onSessionEnded,
    onNotice,
    refreshProject,
    onProjectStale,
  );
  const disclosure = usePlanDisclosure(
    state.page?.items.map(({ id }) => id) ?? [],
  );
  const [modal, setModal] = useState<PlanModal | null>(null);
  const [restoreStatus, setRestoreStatus] = useState<ProjectStatus | "">("");
  const title = useRef<HTMLHeadingElement>(null);
  const focusTarget = useRef<string | null>(null);
  const readOnly = project.status === "ARCHIVED";
  const disabled = busy || state.pending || state.loading || modal !== null;
  const mutationDisabled = disabled || readOnly;
  const shownPlan = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (shownPlan.current && !openPlan)
      focusTarget.current = `plan-open-${shownPlan.current}`;
    shownPlan.current = openPlan?.id ?? null;
  }, [openPlan]);
  // Before paint: a late effect could consume the target of the next action.
  useLayoutEffect(() => {
    if (modal || state.pending || state.loading || !focusTarget.current) return;
    const target = document.getElementById(focusTarget.current);
    focusTarget.current = null;
    if (target instanceof HTMLButtonElement && !target.disabled) target.focus();
    else title.current?.focus();
  }, [modal, openPlan, state.pending, state.loading]);
  function close() {
    setModal(null);
  }
  function requestFocus(id: string) {
    focusTarget.current = id;
  }
  async function open(
    plan: ActionPlan,
    kind: "view" | "edit" | "transition" | "delete",
  ) {
    focusTarget.current =
      kind === "view" ? `plan-open-${plan.id}` : `plan-menu-trigger-${plan.id}`;
    const current = await state.loadForAction(plan.id);
    if (!current) return;
    if (kind === "view") {
      focusTarget.current = null;
      setOpenPlan(current);
      return;
    }
    setRestoreStatus("");
    setModal({
      kind:
        kind === "transition"
          ? current.status === "ARCHIVED"
            ? "restore"
            : "archive"
          : kind,
      plan: current,
    });
  }
  // The open screen shows the confirmed version; without it, return to the list.
  async function finish() {
    if (openPlan) setOpenPlan(await state.loadForAction(openPlan.id));
    close();
  }
  async function save(fields: ActionPlanFields, plan?: ActionPlanDetail) {
    const result = await state.save(fields, plan);
    if (result.kind === "saved") await finish();
    if (result.kind === "conflict" && openPlan) setOpenPlan(result.latest);
    return result;
  }
  async function transition() {
    if (readOnly || !modal) return;
    if (modal.kind === "delete") {
      if (await state.remove(modal.plan)) {
        setOpenPlan(null);
        close();
      }
      return;
    }
    if (
      modal.kind === "archive" &&
      (await state.transition(modal.plan, {
        status: "ARCHIVED",
        expectedFutureSessions: modal.plan.futureSessions,
      }))
    )
      await finish();
    if (
      modal.kind === "restore" &&
      restoreStatus &&
      restoreStatus !== "ARCHIVED" &&
      (await state.transition(modal.plan, { status: restoreStatus }))
    )
      await finish();
  }
  return (
    <section
      id="project-action-plans"
      className="cherry-stack"
      aria-labelledby={
        openPlan ? "planning-projects-title" : "action-plans-title"
      }
    >
      {!modal && (
        <Snackbar
          tone="error"
          message={state.error}
          onDismiss={state.clearError}
        />
      )}
      {openPlan ? (
        <ActionPlanScreen
          plan={openPlan}
          actionsSlot={actionsSlot}
          actions={
            !readOnly && (
              <PlanningActionsMenu
                record={openPlan}
                prefix="plan"
                disabled={mutationDisabled}
                onEdit={() => void open(openPlan, "edit")}
                onArchive={() => void open(openPlan, "transition")}
                onDelete={() => void open(openPlan, "delete")}
              />
            )
          }
        >
          <TasksSection
            key={openPlan.id}
            actionPlanId={openPlan.id}
            planTitle={openPlan.title}
            timezone={timezone}
            busy={disabled}
            readOnlyReason={
              readOnly
                ? "Este projeto está arquivado. Restaure o projeto para alterar as tarefas."
                : openPlan.status === "ARCHIVED"
                  ? "Este plano está arquivado. Restaure o plano para alterar as tarefas."
                  : ""
            }
            emptyMessage="Nenhuma tarefa ainda. Use Nova tarefa para dar o primeiro passo deste plano."
            onSessionEnded={onSessionEnded}
            onNotice={onNotice}
          />
        </ActionPlanScreen>
      ) : (
        <>
          <div className="cherry-section-head">
            <h2 id="action-plans-title" ref={title} tabIndex={-1}>
              Planos de ação
            </h2>
            {Boolean(state.page?.items.length) && (
              <Button variant="quiet" onClick={disclosure.toggleAll}>
                {disclosure.allOpen ? "Recolher tudo" : "Expandir tudo"}
              </Button>
            )}
            <Button
              id="new-plan-button"
              disabled={mutationDisabled || Boolean(state.loadError)}
              onClick={() => {
                state.clearError();
                focusTarget.current = "new-plan-button";
                setModal({ kind: "create" });
              }}
            >
              Novo plano
            </Button>
          </div>
          {readOnly && (
            <p className="cherry-note">
              Este projeto está arquivado. Restaure o projeto para alterar seus
              planos.
            </p>
          )}
          <div className="cherry-filters">
            <label className="sr-only" htmlFor="plan-filter">
              Mostrar planos
            </label>
            <select
              id="plan-filter"
              className="cherry-select"
              value={state.filter}
              disabled={state.pending || busy || modal !== null}
              onChange={(event) =>
                state.changeFilter(
                  event.target.value === "ARCHIVED" ? "ARCHIVED" : "current",
                )
              }
            >
              <option value="current">Não arquivados</option>
              <option value="ARCHIVED">Arquivados</option>
            </select>
          </div>
          <ActionPlansList
            state={state}
            disclosure={disclosure}
            timezone={timezone}
            readOnly={readOnly}
            disabled={disabled}
            mutationDisabled={mutationDisabled}
            requestFocus={requestFocus}
            open={open}
            onSessionEnded={onSessionEnded}
            onNotice={onNotice}
          />
        </>
      )}
      <ActionPlanDialogs
        modal={modal}
        setModal={setModal}
        restoreStatus={restoreStatus}
        setRestoreStatus={setRestoreStatus}
        state={state}
        readOnly={readOnly}
        timezone={timezone}
        close={close}
        save={save}
        transition={transition}
      />
    </section>
  );
}
