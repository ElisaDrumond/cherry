import { useLayoutEffect, useState } from "react";
import { Button } from "../../shared/ui/Button";
import type { sessions as loadSessions } from "../auth/auth-api";
import { AccountConfirmDialog } from "./AccountConfirmDialog";
import type { AccountAction } from "./pending-account-action";
import { useFocusFallback } from "./useFocusFallback";

type Session = Awaited<ReturnType<typeof loadSessions>>[number];

type ConnectedDevicesProps = {
  sessions: Session[];
  isBusy: boolean;
  pendingAction: string | null;
  /** Action interrupted by a new sign-in, still waiting for confirmation. */
  resumed: AccountAction | null;
  onResumed: () => void;
  onRevoke: (id: string, isCurrent: boolean) => Promise<void>;
  onRefresh: () => void;
};

const DEVICES: Record<string, string> = {
  desktop: "Computador",
  mobile: "Celular",
  tablet: "Tablet",
};

function deviceName({ browser, operatingSystem, device }: Session): string {
  return (
    [browser, operatingSystem, device ? DEVICES[device] : null]
      .filter(Boolean)
      .join(" · ") || "Dispositivo não identificado"
  );
}

const formatInstant = (instant: string) =>
  new Date(instant).toLocaleString("pt-BR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export function ConnectedDevices({
  sessions,
  isBusy,
  pendingAction,
  resumed,
  onResumed,
  onRevoke,
  onRefresh,
}: ConnectedDevicesProps) {
  const [revokingId, setRevokingId] = useState(
    resumed?.kind === "revoke-session" ? resumed.targetId : null,
  );
  const revoking = sessions.find(({ id }) => id === revokingId);
  useFocusFallback(revoking !== undefined);

  useLayoutEffect(() => {
    if (resumed) onResumed();
  }, [resumed, onResumed]);

  async function revoke({ id, isCurrent }: Session) {
    await onRevoke(id, isCurrent);
    setRevokingId(null);
  }

  return (
    <section id="auth-sessions" aria-labelledby="auth-title">
      {sessions.length === 0 && (
        <p className="cherry-feedback">
          Nenhuma sessão retornada. Atualize a lista para consultar novamente.
        </p>
      )}
      <ul>
        {sessions.map((session) => (
          <li key={session.id} className="cherry-record cherry-device">
            <div>
              <strong>{deviceName(session)}</strong>
              <span
                className="cherry-muted"
                data-current={session.isCurrent ? "" : undefined}
              >
                {session.isCurrent ? "Esta sessão" : "Outra sessão"}
              </span>
            </div>
            <dl>
              {session.createdAt && (
                <>
                  <dt>Entrada</dt>
                  <dd>
                    <time dateTime={session.createdAt}>
                      {formatInstant(session.createdAt)}
                    </time>
                  </dd>
                </>
              )}
              <dt>Expira</dt>
              <dd>
                <time dateTime={session.expiresAt}>
                  {formatInstant(session.expiresAt)}
                </time>
              </dd>
              <dt>Localização aproximada</dt>
              <dd>
                {session.location ??
                  (session.localEnvironment
                    ? "Indisponível no ambiente local"
                    : "Indisponível")}
              </dd>
            </dl>
            <Button
              variant="secondary"
              aria-label={
                session.isCurrent
                  ? undefined
                  : `Revogar o acesso de ${deviceName(session)}`
              }
              blocked={isBusy}
              onClick={() => setRevokingId(session.id)}
            >
              {session.isCurrent ? "Revogar esta sessão" : "Revogar"}
            </Button>
          </li>
        ))}
      </ul>
      <Button
        className="cherry-account-refresh"
        variant="quiet"
        blocked={isBusy}
        busy={pendingAction === "refresh"}
        onClick={onRefresh}
      >
        Atualizar lista
      </Button>
      {revoking && (
        <AccountConfirmDialog
          title={
            revoking.isCurrent
              ? "Revogar esta sessão?"
              : "Revogar o acesso deste dispositivo?"
          }
          text={
            revoking.isCurrent
              ? "Você sai do Cherry agora e precisa entrar novamente."
              : `${deviceName(revoking)}. Será preciso entrar novamente nesse dispositivo.`
          }
          confirmLabel="Revogar sessão"
          pending={pendingAction === `revoke:${revoking.id}`}
          onConfirm={() => void revoke(revoking)}
          onCancel={() => setRevokingId(null)}
        />
      )}
    </section>
  );
}
