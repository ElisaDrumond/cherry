import { useEffect, useRef, useState } from "react";
import { Button } from "../../../shared/ui/Button";
import { Snackbar } from "../../../shared/ui/Snackbar";
import type { ProjectDetail, ProjectStatus } from "../projects/projects-api";
import type { ActionPlan, ActionPlanFields } from "./action-plans-api";
import { useActionPlans } from "./useActionPlans";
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
}: {
  project: ProjectDetail;
  timezone: string;
  busy: boolean;
  onSessionEnded: () => void;
  onNotice: (message: string) => void;
  refreshProject: () => Promise<ProjectDetail | null>;
  onProjectStale: () => void;
}) {
  const state = useActionPlans(
    project.id,
    onSessionEnded,
    onNotice,
    refreshProject,
    onProjectStale,
  );
  const [modal, setModal] = useState<PlanModal | null>(null);
  const [restoreStatus, setRestoreStatus] = useState<ProjectStatus | "">("");
  const title = useRef<HTMLHeadingElement>(null);
  const focusTarget = useRef<string | null>(null);
  const readOnly = project.status === "ARCHIVED";
  const disabled = busy || state.pending || state.loading || modal !== null;
  const mutationDisabled = disabled || readOnly;
  useEffect(() => {
    if (modal || state.pending || state.loading || !focusTarget.current) return;
    const target = document.getElementById(focusTarget.current);
    focusTarget.current = null;
    if (target instanceof HTMLButtonElement && !target.disabled) target.focus();
    else title.current?.focus();
  }, [modal, state.pending, state.loading]);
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
  async function save(fields: ActionPlanFields) {
    if (readOnly || !modal) return;
    if (
      await state.save(fields, modal.kind === "edit" ? modal.plan : undefined)
    )
      close();
  }
  async function transition() {
    if (readOnly || !modal) return;
    if (modal.kind === "delete") {
      if (await state.remove(modal.plan)) close();
      return;
    }
    if (
      modal.kind === "archive" &&
      (await state.transition(modal.plan, {
        status: "ARCHIVED",
        expectedFutureSessions: modal.plan.futureSessions,
      }))
    )
      close();
    if (
      modal.kind === "restore" &&
      restoreStatus &&
      restoreStatus !== "ARCHIVED" &&
      (await state.transition(modal.plan, { status: restoreStatus }))
    )
      close();
  }
  return (
    <section
      id="project-action-plans"
      className="cherry-stack cherry-plans"
      aria-labelledby="action-plans-title"
    >
      <div className="cherry-project-card-header">
        <h2
          id="action-plans-title"
          ref={title}
          tabIndex={-1}
          className="cherry-subheading"
        >
          Planos de ação
        </h2>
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
        <p className="cherry-muted">
          Este projeto está arquivado. Restaure o projeto para alterar seus
          planos.
        </p>
      )}
      <div className="cherry-area-field cherry-plan-filter">
        <label htmlFor="plan-filter">Mostrar planos</label>
        <select
          id="plan-filter"
          className="cherry-input"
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
      {!modal && (
        <Snackbar
          tone="error"
          message={state.error}
          onDismiss={state.clearError}
        />
      )}
      <ActionPlansList
        state={state}
        readOnly={readOnly}
        disabled={disabled}
        mutationDisabled={mutationDisabled}
        requestFocus={requestFocus}
        open={open}
      />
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
