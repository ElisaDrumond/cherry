import { Button } from "../../shared/ui/Button";
import { Modal } from "../../shared/ui/Modal";

export function AccountConfirmDialog({
  title,
  text,
  confirmLabel,
  pending,
  onConfirm,
  onCancel,
}: {
  title: string;
  text: string;
  confirmLabel: string;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      title={title}
      titleId="account-confirm-title"
      descriptionId="account-confirm-description"
      pending={pending}
      onCancel={onCancel}
    >
      <p id="account-confirm-description">{text}</p>
      <div className="cherry-modal-actions">
        <Button
          data-dialog-initial-focus
          variant="secondary"
          disabled={pending}
          onClick={onCancel}
        >
          Cancelar
        </Button>
        <Button busy={pending} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
