import { Button } from "../../shared/ui/Button";
import { formatCooldown } from "./email-cooldown";

type SignInFormProps = {
  email: string;
  isGoogleEnabled: boolean;
  isBusy: boolean;
  pendingAction: string | null;
  secondsUntilResend: number;
  hasEmailCooldown: boolean;
  onEmailChange: (email: string) => void;
  onGoogle: () => void;
  onRequestEmail: () => void;
};

export function SignInForm({
  email,
  isGoogleEnabled,
  isBusy,
  pendingAction,
  secondsUntilResend,
  hasEmailCooldown,
  onEmailChange,
  onGoogle,
  onRequestEmail,
}: SignInFormProps) {
  return (
    <>
      <Button
        variant="google"
        fullWidth
        disabled={!isGoogleEnabled}
        blocked={isBusy}
        busy={pendingAction === "google"}
        onClick={onGoogle}
      >
        Entrar com Google
      </Button>
      {!isGoogleEnabled && (
        <p className="cherry-muted">
          Login Google indisponível neste ambiente.
        </p>
      )}
      <div className="cherry-divider">ou por e-mail</div>
      <form
        className="cherry-form"
        onSubmit={(event) => {
          event.preventDefault();
          onRequestEmail();
        }}
      >
        <label htmlFor="login-email">Seu e-mail</label>
        <input
          id="login-email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          value={email}
          onChange={(event) => onEmailChange(event.target.value)}
          placeholder="seu@email.com"
          className="cherry-input"
        />
        <Button
          type="submit"
          fullWidth
          blocked={isBusy}
          busy={pendingAction === "request-email"}
          disabled={secondsUntilResend > 0}
        >
          {secondsUntilResend > 0
            ? `Reenviar em ${formatCooldown(secondsUntilResend)}`
            : hasEmailCooldown
              ? "Reenviar link de entrada"
              : "Receber link de entrada"}
        </Button>
      </form>
      <p className="cherry-muted">
        Seus métodos de entrada precisam ser vinculados por você. Entrar
        com Google não conecta sua agenda.
      </p>
    </>
  );
}
