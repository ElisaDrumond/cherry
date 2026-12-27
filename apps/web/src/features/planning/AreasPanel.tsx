import { useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { Button } from "../../shared/ui/Button";
import { Icon } from "../../shared/ui/Icon";
import { Modal } from "../../shared/ui/Modal";
import { Snackbar } from "../../shared/ui/Snackbar";
import { AreaActionsMenu } from "./AreaActionsMenu";
import { AreaForm } from "./AreaForm";
import { AreaProjects } from "./AreaProjects";
import type { Area, AreaFields, AreaState } from "./areas-api";
import type { Project } from "./projects/projects-api";
import { useAreas } from "./useAreas";

type DropTarget = { id: string; placement: "before" | "after" };

export function AreasPanel({
  projects,
  onOpenProject,
  onShowProjects,
  onSessionEnded,
  onNotice,
  onChanged,
}: {
  /** Every current project, from the navigation index; empty if it failed. */
  projects: Project[];
  onOpenProject: (id: string) => void;
  onShowProjects: (areaId: string) => void;
  onSessionEnded: () => void;
  onNotice: (message: string) => void;
  onChanged: () => void;
}) {
  const state = useAreas(onSessionEnded, onNotice, onChanged);
  const [editing, setEditing] = useState<Area | "new" | null>(null);
  const [deleting, setDeleting] = useState<Area | null>(null);
  const focusAfterForm = useRef<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const drag = useRef<{ id: string; pointer: number } | null>(null);
  const focusAfterMove = useRef<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [drop, setDrop] = useState<DropTarget | null>(null);
  const disabled = state.pending || state.loading;
  const items = state.page?.items ?? [];
  const canMove = state.filter === "active" && items.length > 1;
  const isFormOpen = editing !== null || deleting !== null;
  const moveDisabled = disabled || isFormOpen;

  // Before paint: a late effect could consume the target of the next action.
  useLayoutEffect(() => {
    if (state.loading || state.pending || !focusAfterMove.current) return;
    const control = document.getElementById(focusAfterMove.current);
    focusAfterMove.current = null;
    if (control && !control.closest("[hidden]")) control.focus();
  }, [state.loading, state.pending]);

  useLayoutEffect(() => {
    if (isFormOpen || disabled || !focusAfterForm.current) return;
    const target = document.getElementById(focusAfterForm.current);
    focusAfterForm.current = null;
    if (target instanceof HTMLButtonElement && !target.disabled) {
      target.focus();
    } else {
      title.current?.focus();
    }
  }, [isFormOpen, disabled]);

  function openForm(area: Area | "new") {
    state.clearMutationError();
    focusAfterForm.current =
      area === "new" ? "new-area-button" : `area-menu-trigger-${area.id}`;
    setEditing(area);
  }

  function confirmDelete(area: Area) {
    state.clearMutationError();
    focusAfterForm.current = `area-menu-trigger-${area.id}`;
    setDeleting(area);
  }

  function closeForm() {
    setEditing(null);
    setDeleting(null);
  }

  async function save(fields: AreaFields) {
    const area = editing === "new" ? undefined : (editing ?? undefined);
    if (await state.save(fields, area)) closeForm();
  }

  async function remove() {
    if (!deleting) return;
    await state.remove(deleting);
    closeForm();
  }

  function resetDrag() {
    drag.current = null;
    setDragging(null);
    setDrop(null);
  }

  function targetAt(event: PointerEvent<HTMLButtonElement>): DropTarget | null {
    const row = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-area-id]");
    const id = row?.dataset.areaId;
    if (!row || !id || id === drag.current?.id) return null;
    const bounds = row.getBoundingClientRect();
    return {
      id,
      placement:
        event.clientY < bounds.top + bounds.height / 2 ? "before" : "after",
    };
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, area: Area) {
    if (!canMove || moveDisabled || !event.isPrimary || event.button !== 0)
      return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: area.id, pointer: event.pointerId };
    setDragging(area.id);
  }

  function continueDrag(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.pointer !== event.pointerId) return;
    setDrop(targetAt(event));
    if (event.clientY > window.innerHeight - 48) window.scrollBy(0, 24);
    if (event.clientY < 48) window.scrollBy(0, -24);
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>) {
    const source = drag.current;
    if (!source || source.pointer !== event.pointerId) return;
    const target = targetAt(event);
    resetDrag();
    const area = items.find((item) => item.id === source.id);
    const other = items.find((item) => item.id === target?.id);
    if (area && other && target && !moveDisabled)
      void state.move(area, other, target.placement);
  }

  // Focus returns to the control that moved the area: its handle or its menu.
  function moveBy(area: Area, offset: -1 | 1, control: string) {
    const target = neighbour(area, offset);
    if (target && !moveDisabled) {
      focusAfterMove.current = control;
      void state.move(area, target, offset === -1 ? "before" : "after");
    }
  }

  function neighbour(area: Area, offset: -1 | 1) {
    if (!canMove) return undefined;
    return items[items.findIndex((item) => item.id === area.id) + offset];
  }

  function moveAction(area: Area, offset: -1 | 1) {
    return neighbour(area, offset)
      ? () => moveBy(area, offset, `area-menu-trigger-${area.id}`)
      : undefined;
  }

  return (
    <section
      id="planning-areas"
      aria-labelledby="planning-areas-title"
      className="cherry-stack cherry-areas"
    >
      <div className="cherry-page-head">
        <div>
          <h1
            ref={title}
            tabIndex={-1}
            className="cherry-heading"
            id="planning-areas-title"
          >
            Áreas
          </h1>
          <p className="cherry-muted">
            Organize seus projetos nas áreas da sua vida.
          </p>
        </div>
        <div className="cherry-areas-controls">
          <label className="sr-only" htmlFor="area-filter">
            Exibir
          </label>
          <select
            id="area-filter"
            value={state.filter}
            className="cherry-select"
            disabled={state.pending}
            onChange={(event) => {
              setEditing(null);
              setDeleting(null);
              state.changeFilter(event.target.value as AreaState);
            }}
          >
            <option value="active">Áreas ativas</option>
            <option value="archived">Áreas arquivadas</option>
            <option value="all">Todas as áreas</option>
          </select>
          <Button
            id="new-area-button"
            disabled={state.pending || isFormOpen}
            onClick={() => openForm("new")}
          >
            Nova área
          </Button>
        </div>
      </div>

      {editing !== null && (
        <AreaForm
          key={editing === "new" ? "new" : `${editing.id}:${editing.version}`}
          area={editing === "new" ? undefined : editing}
          pending={state.pending}
          error={state.mutationError}
          onSave={(fields) => void save(fields)}
          onCancel={closeForm}
        />
      )}

      {deleting && (
        <Modal
          title={`Excluir ${deleting.name}?`}
          titleId="area-delete-title"
          descriptionId="area-delete-description"
          pending={state.pending}
          onCancel={closeForm}
        >
          <p id="area-delete-description">
            Esta ação é definitiva. Áreas com projetos vinculados só podem ser
            arquivadas.
          </p>
          <div className="cherry-modal-actions">
            <Button
              data-dialog-initial-focus
              variant="secondary"
              disabled={state.pending}
              onClick={closeForm}
            >
              Cancelar
            </Button>
            <Button busy={state.pending} onClick={() => void remove()}>
              Excluir definitivamente
            </Button>
          </div>
        </Modal>
      )}

      {!isFormOpen && state.mutationError && (
        <Snackbar
          tone="error"
          message={state.mutationError}
          onDismiss={state.clearMutationError}
        />
      )}

      <div aria-busy={state.loading}>
        {state.loading && <p role="status">Carregando áreas…</p>}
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
          <p className="cherry-muted">
            {state.filter === "archived"
              ? "Nenhuma área arquivada."
              : "Nenhuma área por aqui ainda."}
          </p>
        )}
        <ul className="cherry-areas-list">
          {items.map((area) => (
            <li
              className="cherry-area-record"
              key={area.id}
              data-area-id={area.id}
              data-dragging={dragging === area.id ? "" : undefined}
              data-drop={drop?.id === area.id ? drop.placement : undefined}
            >
              {canMove && (
                <button
                  type="button"
                  id={`area-handle-${area.id}`}
                  className="cherry-area-handle"
                  aria-label={`Reordenar ${area.name}`}
                  aria-describedby="area-order-help"
                  title="Arrastar para reordenar"
                  disabled={moveDisabled}
                  onPointerDown={(event) => startDrag(event, area)}
                  onPointerMove={continueDrag}
                  onPointerUp={finishDrag}
                  onPointerCancel={resetDrag}
                  onLostPointerCapture={resetDrag}
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowUp" && event.key !== "ArrowDown")
                      return;
                    event.preventDefault();
                    moveBy(
                      area,
                      event.key === "ArrowUp" ? -1 : 1,
                      `area-handle-${area.id}`,
                    );
                  }}
                >
                  <Icon name="grip" />
                </button>
              )}
              <div className="cherry-area-name">
                <span
                  aria-hidden="true"
                  className="cherry-area-marker"
                  style={{ backgroundColor: area.color ?? undefined }}
                />
                <strong>{area.name}</strong>
                {area.archivedAt && (
                  <span className="cherry-muted">Arquivada</span>
                )}
              </div>
              <AreaProjects
                area={area}
                projects={projects.filter(({ areaId }) => areaId === area.id)}
                onOpenProject={onOpenProject}
                onShowAll={() => onShowProjects(area.id)}
              />
              <AreaActionsMenu
                area={area}
                disabled={moveDisabled}
                onEdit={() => openForm(area)}
                onArchive={() => void state.archive(area)}
                onDelete={() => confirmDelete(area)}
                onMoveUp={moveAction(area, -1)}
                onMoveDown={moveAction(area, 1)}
              />
            </li>
          ))}
        </ul>
        {canMove && (
          <p
            id="area-order-help"
            className="cherry-muted cherry-area-order-help"
          >
            Arraste pela alça para organizar. No teclado, use as setas para cima
            e para baixo.
          </p>
        )}
        {(state.hasPrevious || state.page?.nextCursor) && (
          <div className="cherry-area-actions">
            <Button
              variant="secondary"
              disabled={moveDisabled || !state.hasPrevious}
              onClick={state.previous}
            >
              Anterior
            </Button>
            <Button
              variant="secondary"
              disabled={moveDisabled || !state.page?.nextCursor}
              onClick={state.next}
            >
              Próxima
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
