import { Button } from "../../shared/ui/Button";
import type { sessions as loadSessions } from "../auth/auth-api";

type ConnectedDevicesProps = {
  sessions: Awaited<ReturnType<typeof loadSessions>>;
  isBusy: boolean;
  pendingAction: string | null;
  onRevoke: (id: string, isCurrent: boolean) => void;
  onRefresh: () => void;
};

export function ConnectedDevices({
  sessions,
  isBusy,
  pendingAction,
  onRevoke,
  onRefresh,
}: ConnectedDevicesProps) {
  return (
    <section
      id="auth-sessions"
      className="cherry-panel"
      aria-labelledby="sessions-title"
    >
      <h2 id="sessions-title" className="cherry-subheading">
        Dispositivos conectados
      </h2>
      <p className="cherry-muted">
        Revise onde sua conta está conectada. Revogar uma sessão exige
        uma nova entrada naquele acesso.
      </p>
      {sessions.length === 0 && (
        <p className="cherry-feedback">
          Nenhuma sessão retornada. Atualize o estado para consultar
          novamente.
        </p>
      )}
      <ul className="cherry-record-list">
        {sessions.map((session) => (
          <li key={session.id} className="cherry-record">
            <div>
              {session.isCurrent ? (
                <span className="cherry-status-label">Esta sessão</span>
              ) : (
                <strong>Outra sessão</strong>
              )}
              <p className="mt-2 font-medium">
                {[
                  session.browser,
                  session.operatingSystem,
                  session.device === "desktop"
                    ? "Computador"
                    : session.device === "mobile"
                      ? "Celular"
                      : session.device === "tablet"
                        ? "Tablet"
                        : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Dispositivo não identificado"}
              </p>
              <p className="cherry-muted">
                Localização aproximada:{" "}
                {session.location ??
                  (session.localEnvironment
                    ? "Indisponível no ambiente local"
                    : "Indisponível")}
              </p>
              {session.createdAt && (
                <time dateTime={session.createdAt}>
                  Entrada:{" "}
                  {new Date(session.createdAt).toLocaleString("pt-BR")}
                </time>
              )}
              <time dateTime={session.expiresAt}>
                Expira:{" "}
                {new Date(session.expiresAt).toLocaleString("pt-BR")}
              </time>
            </div>
            <Button
              variant="secondary"
              blocked={isBusy}
              busy={pendingAction === `revoke:${session.id}`}
              onClick={() => onRevoke(session.id, session.isCurrent)}
            >
              Revogar{" "}
              {session.isCurrent ? "esta sessão" : "outra sessão"}
            </Button>
          </li>
        ))}
      </ul>
      <Button
        variant="secondary"
        blocked={isBusy}
        busy={pendingAction === "refresh"}
        onClick={onRefresh}
      >
        Atualizar estado da sessão
      </Button>
    </section>
  );
}
