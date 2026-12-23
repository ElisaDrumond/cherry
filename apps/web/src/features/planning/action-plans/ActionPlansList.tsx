import { useRef, useState } from "react";
import type { PointerEvent, RefObject } from "react";
import { Button } from "../../../shared/ui/Button";
import { PlanningActionsMenu } from "../PlanningActionsMenu";
import { STATUS_LABELS } from "../projects/projects-api";
import type { ActionPlan } from "./action-plans-api";
import type { useActionPlans } from "./useActionPlans";
import { Period } from "./ActionPlanPeriod";

type Drop = { id: string; placement: "before" | "after" };

export function ActionPlansList({
  state, readOnly, disabled, mutationDisabled, focusTarget, open,
}: {
  state: ReturnType<typeof useActionPlans>;
  readOnly: boolean;
  disabled: boolean;
  mutationDisabled: boolean;
  focusTarget: RefObject<string | null>;
  open: (plan: ActionPlan, kind: "view" | "edit" | "transition" | "delete") => Promise<void>;
}) {
  const drag = useRef<{ id: string; pointer: number } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const items = state.page?.items ?? [];
  const canMove = state.filter === "current" && !readOnly;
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
                onDelete={() => void open(plan, "delete")}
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
  );
}
