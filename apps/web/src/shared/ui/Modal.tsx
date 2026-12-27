import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";

type ModalProps = {
  title: string;
  titleId: string;
  descriptionId?: string;
  pending: boolean;
  onCancel: () => void;
  /** Wider, with its own header; the content brings a body and a footer. */
  form?: boolean;
  children: ReactNode;
};

export function Modal({
  title,
  titleId,
  descriptionId,
  pending,
  onCancel,
  form = false,
  children,
}: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    element.querySelector<HTMLElement>("[data-dialog-initial-focus]")?.focus();
    return () => element.close();
  }, []);

  // On the body, so an inert or hidden ancestor cannot disable the dialog.
  return createPortal(
    <dialog
      ref={dialog}
      className={`cherry-modal${form ? " cherry-modal--form" : ""}`}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onCancel();
      }}
      onKeyDown={(event) => {
        // Handled here because browsers let a second Escape close the dialog
        // without asking, and the question of a form needs both.
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        if (!pending) onCancel();
      }}
      onClose={() => {
        // The same happens to the back gesture: only React closes a dialog.
        if (dialog.current && !dialog.current.open) dialog.current.showModal();
      }}
    >
      {form ? (
        <div className="cherry-dialog-head">
          <h2 id={titleId} className="cherry-subheading">
            {title}
          </h2>
          <button
            type="button"
            className="cherry-icon-button"
            aria-label="Fechar sem salvar"
            disabled={pending}
            onClick={onCancel}
          >
            <Icon name="close" />
          </button>
        </div>
      ) : (
        <h2 id={titleId} className="cherry-subheading">
          {title}
        </h2>
      )}
      {children}
    </dialog>,
    document.body,
  );
}
