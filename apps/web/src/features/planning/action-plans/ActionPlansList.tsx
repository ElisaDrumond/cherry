import { useRef, useState } from "react";
import type { PointerEvent } from "react";
import { Button } from "../../../shared/ui/Button";
import { Icon } from "../../../shared/ui/Icon";
import { PlanningActionsMenu } from "../PlanningActionsMenu";
import { ProjectState } from "../projects/ProjectRow";
import { formatProjectPeriod } from "../projects/projects-api";
import type { ActionPlan } from "./action-plans-api";
import type { useActionPlans } from "./useActionPlans";
import { PlanTasks } from "./PlanTasks";
import type { usePlanDisclosure } from "./usePlanDisclosure";

type Drop = { id: string; placement: "before" | "after" };

export function ActionPlansList({
  state,
  disclosure,
  timezone,
  readOnly,
  disabled,
  mutationDisabled,
  requestFocus,
  open,
  onSessionEnded,
  onNotice,
}: {
  state: ReturnType<typeof useActionPlans>;
  disclosure: ReturnType<typeof usePlanDisclosure>;
  timezone: string;
  readOnly: boolean;
  disabled: boolean;
  mutationDisabled: boolean;
  requestFocus: (id: string) => void;
  open: (
    plan: ActionPlan,
    kind: "view" | "edit" | "transition" | "delete",
  ) => Promise<void>;
  onSessionEnded: () => void;
  onNotice: (message: string) => void;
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
  // Only headers are targets: an expanded plan has its tasks below.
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
      requestFocus(`plan-handle-${source.id}`);
      void state.move(source, other, target.placement);
    }
  }
  function moveBy(plan: ActionPlan, offset: -1 | 1, focusId: string) {
    requestFocus(focusId);
    void state.moveAdjacent(plan, offset);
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
        <p id="plan-order-help" className="sr-only">
          Arraste pela alça para organizar. No teclado, use as setas para cima e
          para baixo.
        </p>
      )}
      <ul className="cherry-plans-list">
        {items.map((plan, index) => {
          const isOpen = disclosure.isOpen(plan.id);
          const canMoveUp = canMove && (index > 0 || state.hasPrevious);
          const canMoveDown =
            canMove &&
            (index < items.length - 1 || Boolean(state.page?.nextCursor));
          const handleId = `plan-handle-${plan.id}`;
          const menuId = `plan-menu-trigger-${plan.id}`;
          return (
            <li
              key={plan.id}
              className="cherry-plan"
              data-dragging={dragging === plan.id ? "" : undefined}
              data-drop={drop?.id === plan.id ? drop.placement : undefined}
            >
              <div className="cherry-plan-head" data-plan-id={plan.id}>
                {canMove && (
                  <button
                    type="button"
                    id={handleId}
                    className="cherry-area-handle"
                    aria-label={`Reordenar ${plan.title}`}
                    aria-describedby="plan-order-help"
                    title="Arrastar para reordenar"
                    disabled={mutationDisabled || !(canMoveUp || canMoveDown)}
                    onPointerDown={(event) => startDrag(event, plan)}
                    onPointerMove={continueDrag}
                    onPointerUp={finishDrag}
                    onPointerCancel={resetDrag}
                    onLostPointerCapture={resetDrag}
                    onKeyDown={(event) => {
                      if (event.key !== "ArrowUp" && event.key !== "ArrowDown")
                        return;
                      event.preventDefault();
                      const up = event.key === "ArrowUp";
                      if (mutationDisabled || !(up ? canMoveUp : canMoveDown))
                        return;
                      moveBy(plan, up ? -1 : 1, handleId);
                    }}
                  >
                    <Icon name="grip" />
                  </button>
                )}
                <button
                  type="button"
                  id={`plan-toggle-${plan.id}`}
                  className="cherry-plan-toggle"
                  aria-expanded={isOpen}
                  aria-controls={isOpen ? `plan-tasks-${plan.id}` : undefined}
                  aria-label={`${isOpen ? "Recolher" : "Expandir"} ${plan.title}`}
                  onClick={() => disclosure.toggle(plan.id)}
                >
                  <Icon name="chevron" />
                </button>
                <div className="cherry-plan-main">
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
                  <div className="cherry-plan-facts">
                    <span className="cherry-date">
                      {formatProjectPeriod(plan.startDate, plan.dueDate)}
                    </span>
                    <ProjectState project={plan} />
                  </div>
                </div>
                {!readOnly && (
                  <PlanningActionsMenu
                    record={plan}
                    prefix="plan"
                    disabled={mutationDisabled}
                    onMoveUp={
                      canMoveUp ? () => moveBy(plan, -1, menuId) : undefined
                    }
                    onMoveDown={
                      canMoveDown ? () => moveBy(plan, 1, menuId) : undefined
                    }
                    onEdit={() => void open(plan, "edit")}
                    onArchive={() => void open(plan, "transition")}
                    onDelete={() => void open(plan, "delete")}
                  />
                )}
              </div>
              {disclosure.wasOpened(plan.id) && (
                <div
                  id={`plan-tasks-${plan.id}`}
                  className="cherry-plan-tasks"
                  hidden={!isOpen}
                >
                  <PlanTasks
                    plan={plan}
                    timezone={timezone}
                    readOnly={readOnly || plan.status === "ARCHIVED"}
                    busy={disabled}
                    onOpenPlan={() => void open(plan, "view")}
                    onSessionEnded={onSessionEnded}
                    onNotice={onNotice}
                  />
                </div>
              )}
            </li>
          );
        })}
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
