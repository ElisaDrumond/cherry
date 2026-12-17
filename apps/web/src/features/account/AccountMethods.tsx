import { Button } from "../../shared/ui/Button";
import type { methods as loadMethods } from "../auth/auth-api";
import { formatCooldown } from "../auth/email-cooldown";

type AccountMethodsProps = {
  methods: Awaited<ReturnType<typeof loadMethods>>;
  isGoogleEnabled: boolean;
  isBusy: boolean;
  pendingAction: string | null;
  secondsUntilResend: number;
  onRemove: (id: string) => void;
  onLinkGoogle: () => void;
  onLinkEmail: () => void;
};

export function AccountMethods({
  methods,
  isGoogleEnabled,
  isBusy,
  pendingAction,
  secondsUntilResend,
  onRemove,
  onLinkGoogle,
  onLinkEmail,
}: AccountMethodsProps) {
  return (
    <section
      id="auth-methods"
      className="cherry-panel"
      aria-labelledby="methods-title"
    >
      <h2 id="methods-title" className="cherry-subheading">
        Métodos de entrada
      </h2>
      <p className="cherry-muted">
        Para vincular, remover ou revogar, entre novamente há menos de
        cinco minutos. Use “Sair” e um método já vinculado.
      </p>
      <ul className="cherry-record-list">
        {methods.map((method) => (
          <li key={method.id} className="cherry-record">
            <span>
              {method.provider === "email"
                ? "Link por e-mail"
                : "Google"}
            </span>
            <Button
              variant="secondary"
              disabled={methods.length < 2}
              blocked={isBusy}
              busy={pendingAction === `remove:${method.id}`}
              onClick={() => onRemove(method.id)}
            >
              Remover{" "}
              {method.provider === "email" ? "e-mail" : "Google"}
            </Button>
          </li>
        ))}
      </ul>
      {!methods.some((method) => method.provider === "google") && (
        <Button
          variant="secondary"
          disabled={!isGoogleEnabled}
          blocked={isBusy}
          busy={pendingAction === "link-google"}
          onClick={onLinkGoogle}
        >
          Vincular Google
        </Button>
      )}
      {!methods.some((method) => method.provider === "email") && (
        <Button
          variant="secondary"
          blocked={isBusy}
          busy={pendingAction === "link-email"}
          disabled={secondsUntilResend > 0}
          onClick={onLinkEmail}
        >
          {secondsUntilResend > 0
            ? `Reenviar em ${formatCooldown(secondsUntilResend)}`
            : "Vincular e-mail"}
        </Button>
      )}
    </section>
  );
}
