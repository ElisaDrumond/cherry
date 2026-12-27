import { Button } from "../../shared/ui/Button";

type ConfirmEmailPanelProps = {
  linkIntent: boolean;
  hasUser: boolean;
  isBusy: boolean;
  pendingAction: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmEmailPanel({
  linkIntent,
  hasUser,
  isBusy,
  pendingAction,
  onConfirm,
  onCancel,
}: ConfirmEmailPanelProps) {
  return (
    <>
      {linkIntent && !hasUser && (
        <p className="cherry-muted">
          Entre com um método já vinculado e solicite novamente o link de
          vinculação.
        </p>
      )}
      <Button
        fullWidth
        disabled={linkIntent && !hasUser}
        blocked={isBusy}
        busy={pendingAction === "confirm"}
        onClick={onConfirm}
      >
        {linkIntent
          ? "Confirmar e vincular e-mail à minha conta"
          : "Confirmar entrada"}
      </Button>
      <Button variant="secondary" fullWidth blocked={isBusy} onClick={onCancel}>
        Cancelar
      </Button>
    </>
  );
}
