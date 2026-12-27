import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "../../shared/ui/Button";
import type { methods as loadMethods } from "../auth/auth-api";
import { formatCooldown } from "../auth/email-cooldown";
import { AccountConfirmDialog } from "./AccountConfirmDialog";
import { methodName } from "./method-name";
import type { AccountAction } from "./pending-account-action";
import { useFocusFallback } from "./useFocusFallback";

type AccountMethodsProps = {
  email: string;
  methods: Awaited<ReturnType<typeof loadMethods>>;
  isGoogleEnabled: boolean;
  isBusy: boolean;
  pendingAction: string | null;
  secondsUntilResend: number;
  /** Action interrupted by a new sign-in, still waiting for confirmation. */
  resumed: AccountAction | null;
  onResumed: () => void;
  onRemove: (id: string) => Promise<void>;
  onLinkGoogle: () => void;
  onLinkEmail: () => void;
};

const shortName = (provider: string) =>
  provider === "email" ? "e-mail" : "Google";

export function AccountMethods({
  email,
  methods,
  isGoogleEnabled,
  isBusy,
  pendingAction,
  secondsUntilResend,
  resumed,
  onResumed,
  onRemove,
  onLinkGoogle,
  onLinkEmail,
}: AccountMethodsProps) {
  const section = useRef<HTMLElement>(null);
  const [removingId, setRemovingId] = useState(
    resumed?.kind === "remove-method" ? resumed.targetId : null,
  );
  const removing = methods.find(({ id }) => id === removingId);
  useFocusFallback(removing !== undefined);
  const isLinked = (provider: string) =>
    methods.some((method) => method.provider === provider);

  useLayoutEffect(() => {
    if (!resumed) return;
    if (resumed.kind === "link-google" || resumed.kind === "link-email")
      section.current
        ?.querySelector<HTMLElement>(`[data-link="${resumed.kind}"]`)
        ?.focus();
    onResumed();
  }, [resumed, onResumed]);

  async function remove(id: string) {
    await onRemove(id);
    setRemovingId(null);
  }

  return (
    <section ref={section} id="auth-methods" aria-labelledby="auth-title">
      <ul>
        {methods.map((method) => (
          <li key={method.id} className="cherry-record">
            <div>
              <strong>{methodName(method.provider)}</strong>
              <span className="cherry-muted">
                {method.provider === "email"
                  ? `Um link de uso único chega em ${email}.`
                  : "Entrada com sua conta Google. Não conecta sua agenda."}
              </span>
            </div>
            <Button
              variant="secondary"
              aria-label={`Remover ${shortName(method.provider)}`}
              disabled={methods.length < 2}
              blocked={isBusy}
              onClick={() => setRemovingId(method.id)}
            >
              Remover
            </Button>
          </li>
        ))}
        {!isLinked("google") && (
          <li className="cherry-record">
            <div>
              <strong>Google</strong>
              <span className="cherry-muted">Ainda não vinculado</span>
            </div>
            <Button
              variant="secondary"
              data-link="link-google"
              disabled={!isGoogleEnabled}
              blocked={isBusy}
              busy={pendingAction === "link-google"}
              onClick={onLinkGoogle}
            >
              Vincular Google
            </Button>
          </li>
        )}
        {!isLinked("email") && (
          <li className="cherry-record">
            <div>
              <strong>Link por e-mail</strong>
              <span className="cherry-muted">Ainda não vinculado</span>
            </div>
            <Button
              variant="secondary"
              data-link="link-email"
              blocked={isBusy}
              busy={pendingAction === "link-email"}
              disabled={secondsUntilResend > 0}
              onClick={onLinkEmail}
            >
              {secondsUntilResend > 0
                ? `Reenviar em ${formatCooldown(secondsUntilResend)}`
                : "Vincular e-mail"}
            </Button>
          </li>
        )}
      </ul>
      {methods.length < 2 && (
        <p className="cherry-muted cherry-account-help">
          Mantenha pelo menos um método vinculado para conseguir entrar.
        </p>
      )}
      <p className="cherry-muted cherry-account-help">
        Para vincular, remover ou revogar, pedimos uma nova entrada se a última
        tiver mais de cinco minutos.
      </p>
      {removing && (
        <AccountConfirmDialog
          title={`Remover a entrada por ${shortName(removing.provider)}?`}
          text="Você deixa de entrar no Cherry por este método. O outro método vinculado continua funcionando."
          confirmLabel="Remover método"
          pending={pendingAction === `remove:${removing.id}`}
          onConfirm={() => void remove(removing.id)}
          onCancel={() => setRemovingId(null)}
        />
      )}
    </section>
  );
}
