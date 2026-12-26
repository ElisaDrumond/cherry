import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";

export function PlanningActionsMenu({
  record,
  prefix,
  disabled,
  onEdit,
  onArchive,
  onDelete,
}: {
  record: { id: string; title: string; status: string };
  prefix: string;
  disabled: boolean;
  onEdit: () => void;
  onArchive: () => void;
  onDelete?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const visible = open && !disabled;
  const menuId = `${prefix}-menu-${record.id}`;
  useEffect(() => {
    if (!visible) return;
    menu.current?.querySelector("button")?.focus();
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [visible]);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  function choose(action: () => void) {
    close();
    action();
  }
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (!visible) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    const options = Array.from(menu.current?.querySelectorAll("button") ?? []);
    const index = options.findIndex((item) => item === document.activeElement);
    let next: number;
    switch (event.key) {
      case "ArrowDown":
        next = (index + 1) % options.length;
        break;
      case "ArrowUp":
        next = (index + options.length - 1) % options.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = options.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    options[next]?.focus();
  }
  const archiveLabel = record.status === "ARCHIVED" ? "Restaurar" : "Arquivar";
  return (
    <div
      ref={root}
      className="cherry-area-menu"
      onKeyDown={navigate}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        id={`${prefix}-menu-trigger-${record.id}`}
        type="button"
        className="cherry-area-menu-trigger"
        aria-label={`Opções de ${record.title}`}
        aria-haspopup="menu"
        aria-expanded={visible}
        aria-controls={visible ? menuId : undefined}
        title="Mais opções"
        disabled={disabled}
        onClick={() => setOpen(!visible)}
        onKeyDown={(event) => {
          if (!visible && event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span aria-hidden="true">⋮</span>
      </button>
      {visible && (
        <div
          id={menuId}
          ref={menu}
          className="cherry-area-menu-popover"
          role="menu"
          aria-label={`Ações de ${record.title}`}
        >
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            aria-label={`Editar ${record.title}`}
            onClick={() => choose(onEdit)}
          >
            Editar
          </button>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            aria-label={`${archiveLabel} ${record.title}`}
            onClick={() => choose(onArchive)}
          >
            {archiveLabel}
          </button>
          {onDelete && (
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="cherry-area-menu-delete"
              aria-label={`Excluir ${record.title}`}
              onClick={() => choose(onDelete)}
            >
              Excluir
            </button>
          )}
        </div>
      )}
    </div>
  );
}
