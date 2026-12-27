import { useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "./Button";
import { Modal } from "./Modal";

// The window of every form: fixed header and footer, scrollable fields and a
// question before throwing away what was filled in.
export function FormDialog({
  title,
  titleId,
  dirty,
  pending,
  canSubmit,
  submitLabel,
  error,
  notice,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  titleId: string;
  dirty: boolean;
  pending: boolean;
  canSubmit: boolean;
  submitLabel: string;
  error: string;
  /** Takes the place of the buttons and brings its own. */
  notice?: ReactNode;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const [leaving, setLeaving] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const returnTo = useRef<Element | null>(null);

  // Staying goes back to the field in use, or to the first one.
  useLayoutEffect(() => {
    if (leaving || !returnTo.current) return;
    const target = returnTo.current.isConnected
      ? returnTo.current
      : form.current?.querySelector("[data-dialog-initial-focus]");
    returnTo.current = null;
    if (target instanceof HTMLElement) target.focus();
  }, [leaving]);

  function requestClose() {
    if (pending) return;
    if (leaving) setLeaving(false);
    else if (dirty) {
      returnTo.current = document.activeElement;
      setLeaving(true);
    } else onClose();
  }

  return (
    <Modal
      title={title}
      titleId={titleId}
      pending={pending}
      onCancel={requestClose}
      form
    >
      <form
        ref={form}
        className="cherry-dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!pending && !leaving) onSubmit();
        }}
      >
        <div className="cherry-dialog-body">{children}</div>
        {error && (
          <p role="alert" className="cherry-dialog-error">
            {error}
          </p>
        )}
        {leaving ? (
          <div key="leaving" className="cherry-dialog-foot" role="alert">
            <strong>Descartar o que você preencheu?</strong>
            <Button variant="secondary" onClick={onClose}>
              Descartar
            </Button>
            <Button autoFocus onClick={() => setLeaving(false)}>
              Continuar editando
            </Button>
          </div>
        ) : notice ? (
          notice
        ) : (
          <div key="actions" className="cherry-dialog-foot">
            <Button
              variant="secondary"
              disabled={pending}
              onClick={requestClose}
            >
              Cancelar
            </Button>
            <Button type="submit" busy={pending} disabled={!canSubmit}>
              {submitLabel}
            </Button>
          </div>
        )}
      </form>
    </Modal>
  );
}
