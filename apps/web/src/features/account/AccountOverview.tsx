import type { ReactNode } from "react";
import { Button } from "../../shared/ui/Button";
import { Icon } from "../../shared/ui/Icon";
import type {
  methods as loadMethods,
  sessions as loadSessions,
} from "../auth/auth-api";
import type { AccountView } from "./AccountTabs";
import { methodName } from "./method-name";

export function AccountOverview({
  email,
  methods,
  sessions,
  isBusy,
  pendingAction,
  onSignOut,
  onNavigate,
  children,
}: {
  email: string;
  methods: Awaited<ReturnType<typeof loadMethods>>;
  sessions: Awaited<ReturnType<typeof loadSessions>>;
  isBusy: boolean;
  pendingAction: string | null;
  onSignOut: () => void;
  onNavigate: (view: AccountView) => void;
  children?: ReactNode;
}) {
  return (
    <section aria-labelledby="auth-title">
      <div className="cherry-record">
        <div>
          <strong>{email}</strong>
          <span className="cherry-muted">Conta autenticada</span>
        </div>
        <Button
          variant="secondary"
          blocked={isBusy}
          busy={pendingAction === "logout"}
          onClick={onSignOut}
        >
          Sair
        </Button>
      </div>
      <button
        type="button"
        className="cherry-record"
        onClick={() => onNavigate("methods")}
      >
        <span>
          <strong>Métodos de entrada</strong>
          <span className="cherry-muted">
            {methods.map(({ provider }) => methodName(provider)).join(" e ")}
          </span>
        </span>
        <Icon name="chevron" />
      </button>
      <button
        type="button"
        className="cherry-record"
        onClick={() => onNavigate("devices")}
      >
        <span>
          <strong>Dispositivos conectados</strong>
          <span className="cherry-muted">
            {sessions.length}{" "}
            {sessions.length === 1 ? "sessão ativa" : "sessões ativas"}
          </span>
        </span>
        <Icon name="chevron" />
      </button>
      {children}
      <p className="cherry-muted cherry-mobile-only cherry-account-help">
        Em breve: linha do tempo, calendário e Cleo
      </p>
    </section>
  );
}
