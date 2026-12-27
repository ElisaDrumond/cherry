import { useLayoutEffect } from "react";
import { Button } from "../../shared/ui/Button";
import { Modal } from "../../shared/ui/Modal";
import type { methods as loadMethods } from "../auth/auth-api";
import { formatCooldown } from "../auth/email-cooldown";
import { GoogleButton } from "../auth/GoogleButton";

export function ReauthenticationDialog({
  email,
  methods,
  isGoogleEnabled,
  pendingAction,
  sent,
  secondsUntilResend,
  error,
  onGoogle,
  onEmail,
  onCancel,
}: {
  email: string;
  methods: Awaited<ReturnType<typeof loadMethods>>;
  isGoogleEnabled: boolean;
  pendingAction: string | null;
  sent: boolean;
  secondsUntilResend: number;
  error: string;
  onGoogle: () => void;
  onEmail: () => void;
  onCancel: () => void;
}) {
  const pending = pendingAction !== null;
  // The e-mail button is disabled while waiting, which drops the focus.
  useLayoutEffect(() => {
    if (sent && !pending && document.activeElement === document.body)
      document.getElementById("reauthentication-cancel")?.focus();
  }, [sent, pending]);
  const has = (provider: string) =>
    methods.some((method) => method.provider === provider);
  return (
    <Modal
      title="Entre novamente para continuar"
      titleId="reauthentication-title"
      descriptionId="reauthentication-description"
      pending={pending}
      onCancel={onCancel}
    >
      <p id="reauthentication-description">
        Por segurança, esta ação pede uma entrada feita há menos de cinco
        minutos. Depois de entrar, você volta para este ponto e nada muda sem a
        sua confirmação.
      </p>
      {has("google") && (
        <GoogleButton
          disabled={!isGoogleEnabled}
          blocked={pending}
          busy={pendingAction === "google"}
          onClick={onGoogle}
        />
      )}
      {has("email") && (
        <Button
          variant={has("google") ? "secondary" : "primary"}
          fullWidth
          disabled={secondsUntilResend > 0}
          blocked={pending}
          busy={pendingAction === "request-email"}
          onClick={onEmail}
        >
          {secondsUntilResend > 0
            ? `Reenviar em ${formatCooldown(secondsUntilResend)}`
            : sent
              ? "Reenviar link de entrada"
              : "Receber link de entrada"}
        </Button>
      )}
      <p role="status" className="cherry-note" hidden={!sent}>
        {sent &&
          `Enviamos um link para ${email}. Abra-o para continuar de onde parou. Confira também o spam.`}
      </p>
      {error && (
        <p role="alert" className="cherry-feedback cherry-feedback--error">
          {error}
        </p>
      )}
      <div className="cherry-modal-actions">
        <Button
          id="reauthentication-cancel"
          data-dialog-initial-focus
          variant="secondary"
          disabled={pending}
          onClick={onCancel}
        >
          Cancelar
        </Button>
      </div>
    </Modal>
  );
}
