import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { Icon } from "./Icon";

export type MenuItem = {
  label: string;
  ariaLabel: string;
  onSelect: () => void;
  tone?: "danger";
  disabled?: boolean;
};

export function ActionsMenu({
  id,
  triggerId,
  label,
  menuLabel,
  disabled,
  items,
  trigger: content,
  current = false,
}: {
  id: string;
  triggerId: string;
  label: string;
  menuLabel: string;
  disabled: boolean;
  items: MenuItem[];
  /** Replaces the default three-dot icon. */
  trigger?: ReactNode;
  current?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const visible = open && !disabled;

  // Opens upwards when the window, or the bar fixed at its foot, would hide it.
  useLayoutEffect(() => {
    if (!visible || !menu.current || !trigger.current) return;
    const { bottom, height } = menu.current.getBoundingClientRect();
    const reserved =
      parseFloat(
        getComputedStyle(document.documentElement).scrollPaddingBottom,
      ) || 0;
    if (
      bottom > window.innerHeight - reserved &&
      trigger.current.getBoundingClientRect().top >= height
    )
      menu.current.dataset.side = "up";
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    menu.current
      ?.querySelector<HTMLButtonElement>("button:not(:disabled)")
      ?.focus();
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

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (!visible) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    const options = Array.from(
      menu.current?.querySelectorAll<HTMLButtonElement>(
        "button:not(:disabled)",
      ) ?? [],
    );
    const index = options.findIndex((item) => item === document.activeElement);
    let next: number;
    switch (event.key) {
      case "ArrowDown":
        next = (index + 1) % options.length;
        break;
      case "ArrowUp":
        next = (Math.max(index, 0) + options.length - 1) % options.length;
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

  return (
    <div
      ref={root}
      className={content ? "cherry-account-menu" : "cherry-area-menu"}
      onKeyDown={navigate}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        id={triggerId}
        type="button"
        className={
          content ? "cherry-account-trigger" : "cherry-area-menu-trigger"
        }
        aria-current={current || undefined}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={visible}
        aria-controls={visible ? id : undefined}
        title={content ? undefined : "Mais opções"}
        disabled={disabled}
        onClick={() => setOpen(!visible)}
        onKeyDown={(event) => {
          if (!visible && event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        {content ?? <Icon name="more" />}
      </button>
      {visible && (
        <div
          id={id}
          ref={menu}
          className="cherry-area-menu-popover"
          role="menu"
          aria-label={menuLabel}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={
                item.tone === "danger" ? "cherry-area-menu-delete" : undefined
              }
              aria-label={item.ariaLabel}
              disabled={item.disabled}
              onClick={() => {
                close();
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
