import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { Button } from "../../../shared/ui/Button";
import { Modal } from "../../../shared/ui/Modal";
import { Snackbar } from "../../../shared/ui/Snackbar";
import { PlanningActionsMenu } from "../PlanningActionsMenu";
import {
  formatProjectDate,
  PROJECT_STATUSES,
  STATUS_LABELS,
} from "../projects/projects-api";
import type { ProjectDetail, ProjectStatus } from "../projects/projects-api";
import { ActionPlanForm } from "./ActionPlanForm";
import type {
  ActionPlan,
  ActionPlanDetail,
  ActionPlanFields,
} from "./action-plans-api";
import { useActionPlans } from "./useActionPlans";

type PlanModal =
  | { kind: "create" }
  | { kind: "view" | "edit" | "archive" | "restore"; plan: ActionPlanDetail };
type Drop = { id: string; placement: "before" | "after" };

function Period({ plan }: { plan: ActionPlan }) {
  return (
    <span>
      {!plan.startDate && !plan.dueDate
        ? "Sem período previsto"
        : `${plan.startDate ? formatProjectDate(plan.startDate) : "Sem início previsto"} · ${plan.dueDate ? formatProjectDate(plan.dueDate) : "Sem término previsto"}`}
    </span>
  );
}

export function ActionPlansSection({
  project,
  timezone,
  busy,
  onSessionEnded,
  onNotice,
  refreshProject,
}: {
  project: ProjectDetail;
  timezone: string;
  busy: boolean;
  onSessionEnded: () => void;
  onNotice: (message: string) => void;
  refreshProject: () => Promise<ProjectDetail | null>;
}) {
  const state = useActionPlans(
    project.id,
    onSessionEnded,
    onNotice,
    refreshProject,
  );
  const [modal, setModal] = useState<PlanModal | null>(null);
  const [restoreStatus, setRestoreStatus] = useState<ProjectStatus | "">("");
  const title = useRef<HTMLHeadingElement>(null);
  const focusTarget = useRef<string | null>(null);
  const drag = useRef<{ id: string; pointer: number } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const readOnly = project.status === "ARCHIVED";
  const disabled = busy || state.pending || state.loading || modal !== null;
  const mutationDisabled = disabled || readOnly;
  const items = state.page?.items ?? [];
  const canMove = state.filter === "current" && !readOnly;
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
  async function open(plan: ActionPlan, kind: "view" | "edit" | "transition") {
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
  function resetDrag() {
    drag.current = null;
    setDragging(null);
    setDrop(null);
  }
  function targetAt(event: PointerEvent<HTMLButtonElement>): Drop | null {
    const row = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-plan-id]");
    const id = row?.dataset.planId;
    if (!row || !id || id === drag.current?.id) return null;
    const bounds = row.getBoundingClientRect();
    return {
      id,
      placement:
        event.clientY < bounds.top + bounds.height / 2 ? "before" : "after",
    };
  }
  function startDrag(event: PointerEvent<HTMLButtonElement>, plan: ActionPlan) {
    if (!canMove || mutationDisabled || !event.isPrimary || event.button !== 0)
      return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: plan.id, pointer: event.pointerId };
    setDragging(plan.id);
  }
  function continueDrag(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.pointer !== event.pointerId) return;
    setDrop(targetAt(event));
    if (event.clientY > window.innerHeight - 48) window.scrollBy(0, 24);
    if (event.clientY < 48) window.scrollBy(0, -24);
  }
  function finishDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!drag.current || drag.current.pointer !== event.pointerId) return;
    const source = items.find((item) => item.id === drag.current?.id);
    const target = targetAt(event);
    const other = items.find((item) => item.id === target?.id);
    resetDrag();
    if (source && target && other && !mutationDisabled) {
      focusTarget.current = `plan-handle-${source.id}`;
      void state.move(source, other, target.placement);
    }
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
      <div aria-busy={state.loading}>
        {state.loading && <p role="status">Carregando planos…</p>}
        {state.loadError && (
          <div className="cherry-area-field">
            <p role="alert" className="cherry-muted">
              {state.loadError}
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                state.reload();
              }}
            >
              Tentar novamente
            </Button>
          </div>
        )}
        {state.page?.items.length === 0 && (
          <p className="cherry-muted">
            {state.filter === "ARCHIVED"
              ? "Nenhum plano arquivado."
              : readOnly
                ? "Nenhum plano neste projeto."
                : "Divida seu projeto em etapas. Use Novo plano para criar o primeiro plano de ação."}
          </p>
        )}
        {canMove && items.length > 0 && (
          <p
            id="plan-order-help"
            className="cherry-muted cherry-area-order-help"
          >
            Arraste pela alça para organizar. No teclado, use as setas para cima
            e para baixo.
          </p>
        )}
        <ul className="cherry-areas-list cherry-plans-list">
          {items.map((plan, index) => (
            <li
              key={plan.id}
              className="cherry-record cherry-area-record cherry-plan-record"
              data-plan-id={plan.id}
              data-dragging={dragging === plan.id ? "" : undefined}
              data-drop={drop?.id === plan.id ? drop.placement : undefined}
            >
              {canMove && (
                <button
                  type="button"
                  id={`plan-handle-${plan.id}`}
                  className="cherry-area-handle"
                  aria-label={`Reordenar ${plan.title}`}
                  aria-describedby="plan-order-help"
                  title="Arrastar para reordenar"
                  disabled={
                    mutationDisabled ||
                    (items.length === 1 &&
                      !state.hasPrevious &&
                      !state.page?.nextCursor)
                  }
                  onPointerDown={(event) => startDrag(event, plan)}
                  onPointerMove={continueDrag}
                  onPointerUp={finishDrag}
                  onPointerCancel={resetDrag}
                  onLostPointerCapture={resetDrag}
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowUp" && event.key !== "ArrowDown")
                      return;
                    event.preventDefault();
                    if (
                      mutationDisabled ||
                      (event.key === "ArrowUp" &&
                        index === 0 &&
                        !state.hasPrevious) ||
                      (event.key === "ArrowDown" &&
                        index === items.length - 1 &&
                        !state.page?.nextCursor)
                    )
                      return;
                    focusTarget.current = `plan-handle-${plan.id}`;
                    void state.moveAdjacent(
                      plan,
                      event.key === "ArrowUp" ? -1 : 1,
                    );
                  }}
                >
                  <span aria-hidden="true">⠿</span>
                </button>
              )}
              <div className="cherry-plan-content">
                <button
                  type="button"
                  id={`plan-open-${plan.id}`}
                  className="cherry-plan-name"
                  disabled={disabled}
                  aria-label={`Ver plano ${plan.title}`}
                  onClick={() => void open(plan, "view")}
                >
                  {plan.title}
                </button>
                <p className="cherry-muted cherry-plan-period">
                  <Period plan={plan} />
                </p>
              </div>
              <span className="cherry-project-status" data-status={plan.status}>
                {STATUS_LABELS[plan.status]}
              </span>
              {!readOnly && (
                <PlanningActionsMenu
                  record={plan}
                  prefix="plan"
                  disabled={mutationDisabled}
                  onEdit={() => void open(plan, "edit")}
                  onArchive={() => void open(plan, "transition")}
                />
              )}
            </li>
          ))}
        </ul>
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
      </div>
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
    </section>
  );
}
