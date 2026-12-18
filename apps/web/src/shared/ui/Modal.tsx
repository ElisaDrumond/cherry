import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";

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

  return (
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
    </dialog>
  );
}
