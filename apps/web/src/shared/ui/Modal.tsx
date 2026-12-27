import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

type ModalProps = {
  title: string;
  titleId: string;
  descriptionId?: string;
  pending: boolean;
  onCancel: () => void;
  children: ReactNode;
};

export function Modal({
  title,
  titleId,
  descriptionId,
  pending,
  onCancel,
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
      className="cherry-modal"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onCancel();
      }}
    >
      <h2 id={titleId} className="cherry-subheading">
        {title}
      </h2>
      {children}
    </dialog>,
    document.body,
  );
}
