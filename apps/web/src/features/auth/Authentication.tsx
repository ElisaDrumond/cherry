import { useState } from "react";
import { Button } from "../../shared/ui/Button";
import { AccountMethods } from "../account/AccountMethods";
import { ConnectedDevices } from "../account/ConnectedDevices";
import { ConfirmEmailPanel } from "./ConfirmEmailPanel";
import { SignInForm } from "./SignInForm";
import { CalendarPoc } from "../calendar/CalendarPoc";
import { AreasPanel } from "../planning/AreasPanel";
import { InboxPanel } from "../planning/tasks/InboxPanel";
import { ProjectsPanel } from "../planning/projects/ProjectsPanel";
import { Layout } from "../../shared/layouts/Layout";
import type { WorkspaceView } from "../../shared/layouts/Layout";
import { Snackbar } from "../../shared/ui/Snackbar";
import { useAuthentication } from "./useAuthentication";

type AuthenticationProps = {
  connection: "loading" | "connected" | "unavailable";
  connectionMessage: string;
};

export function Authentication({
  connection,
  connectionMessage,
}: AuthenticationProps) {
  const auth = useAuthentication();
  const {
    user,
    isGoogleEnabled,
    isChecking,
    sessionEnded,
    invalidLink,
    pendingAction,
    isBusy,
    notice,
    dismissNotice,
    email,
    setEmail,
    hasEmailCooldown,
    secondsUntilResend,
    message,
    hasError,
    linkIntent,
    token,
    dismissInvalidLink,
    dismissSessionEnded,
    confirmEmail,
    cancelConfirmation,
    requestEmail,
    signInGoogle,
  } = auth;

  if (invalidLink) {
    return (
      <Layout
        isAuthenticated={false}
        connection={connection}
        connectionMessage={connectionMessage}
      >
        <section
          className="cherry-stack cherry-session-ended"
          aria-labelledby="auth-title"
        >
          <p className="cherry-eyebrow cherry-muted">Acesso seguro</p>
          <h1 id="auth-title" className="cherry-heading">
            Este link não está mais disponível.
          </h1>
          <p role="status" className="cherry-muted">
            Utilize o link mais recente enviado ao seu e-mail ou solicite um
            novo para continuar.
          </p>
          <Button fullWidth onClick={dismissInvalidLink}>
            {user ? "Voltar para minha conta" : "Voltar para a entrada"}
          </Button>
        </section>
      </Layout>
    );
  }

  if (sessionEnded) {
    return (
      <Layout
        isAuthenticated={false}
        connection={connection}
        connectionMessage={connectionMessage}
      >
        <section
          className="cherry-stack cherry-session-ended"
          aria-labelledby="auth-title"
        >
          <p className="cherry-eyebrow cherry-muted">Identidade e segurança</p>
          <h1 id="auth-title" className="cherry-heading">
            Sua sessão foi encerrada.
          </h1>
          <p role="status" className="cherry-muted">
            Seu acesso não está mais ativo. Ele pode ter expirado ou sido
            desconectado em outro acesso. Entre novamente para continuar.
          </p>
          <Button fullWidth onClick={dismissSessionEnded}>
            Entrar novamente
          </Button>
        </section>
      </Layout>
    );
  }

  if (isChecking || pendingAction === "confirm") {
    return (
      <Layout
        isAuthenticated={false}
        isChecking
        connection={connection}
        connectionMessage={connectionMessage}
      >
        <p role="status">
          {pendingAction === "confirm"
            ? "Confirmando sua entrada…"
            : "Verificando sua sessão…"}
        </p>
      </Layout>
    );
  }

  if (user && !token) {
    return (
      <Workspace
        key={user.id}
        auth={auth}
        connection={connection}
        connectionMessage={connectionMessage}
      />
    );
  }

  return (
    <Layout
      isAuthenticated={false}
      connection={connection}
      connectionMessage={connectionMessage}
    >
      <section aria-labelledby="auth-title" className="cherry-stack">
        <div>
          <p className="cherry-eyebrow cherry-muted">
            {token ? "Acesso seguro" : "Seu tempo, do seu jeito"}
          </p>
          <h1 id="auth-title" className="cherry-heading">
            {token ? "Confirme sua entrada" : "Entre na Cherry"}
          </h1>
          <p className="cherry-muted">
            {token
              ? "Só mais um passo para continuar com segurança."
              : "Entre com sua conta Google ou receba um link por e-mail."}
          </p>
        </div>
        <p
          role="status"
          aria-live="polite"
          className={`cherry-feedback${hasError ? " cherry-feedback--error" : ""}`}
        >
          {message}
        </p>
        {token ? (
          <ConfirmEmailPanel
            linkIntent={linkIntent}
            hasUser={user !== null}
            isBusy={isBusy}
            pendingAction={pendingAction}
            onConfirm={confirmEmail}
            onCancel={cancelConfirmation}
          />
        ) : (
          <SignInForm
            email={email}
            isGoogleEnabled={isGoogleEnabled}
            isBusy={isBusy}
            pendingAction={pendingAction}
            secondsUntilResend={secondsUntilResend}
            hasEmailCooldown={hasEmailCooldown}
            onEmailChange={setEmail}
            onGoogle={signInGoogle}
            onRequestEmail={requestEmail}
          />
        )}
      </section>
      <Snackbar message={notice} onDismiss={dismissNotice} />
    </Layout>
  );
}

function Workspace({
  auth,
  connection,
  connectionMessage,
}: AuthenticationProps & { auth: ReturnType<typeof useAuthentication> }) {
  const [view, setView] = useState<WorkspaceView>("projects");
  const {
    user,
    endSession,
    methods,
    sessions,
    isGoogleEnabled,
    isBusy,
    pendingAction,
    secondsUntilResend,
    notice,
    dismissNotice,
    showNotice,
    message,
    hasError,
    logout,
    removeMethod,
    linkGoogle,
    linkEmail,
    startCalendar,
    revokeSession,
    refreshSessions,
  } = auth;

  if (!user) return null;

  return (
    <Layout
      isAuthenticated
      view={view}
      onNavigate={(next) => {
        setView(next);
        window.scrollTo(0, 0);
      }}
      connection={connection}
      connectionMessage={connectionMessage}
    >
      {message && (
        <p
          role="status"
          aria-live="polite"
          className={`cherry-feedback${hasError ? " cherry-feedback--error" : ""}`}
        >
          {message}
        </p>
      )}
      {view === "projects" && (
        <ProjectsPanel
          timezone={user.timezone}
          onSessionEnded={endSession}
          onNotice={showNotice}
          onManageAreas={() => {
            setView("areas");
            window.scrollTo(0, 0);
          }}
        />
      )}
      <div hidden={view !== "areas"}>
        <AreasPanel onSessionEnded={endSession} onNotice={showNotice} />
      </div>
      {view === "inbox" && (
        <InboxPanel
          timezone={user.timezone}
          onSessionEnded={endSession}
          onNotice={showNotice}
        />
      )}
      {view === "overview" && (
        <section className="cherry-stack" aria-labelledby="auth-title">
          <div>
            <p className="cherry-eyebrow cherry-muted">Minha conta</p>
            <h1 id="auth-title" className="cherry-heading">
              Sua conta
            </h1>
          </div>
          <div className="cherry-panel cherry-account-header">
            <div>
              <span className="cherry-status-label">Conta autenticada</span>
              <p className="mt-3">
                Sessão ativa: <strong>{user.email}</strong>
              </p>
            </div>
            <Button
              variant="secondary"
              blocked={isBusy}
              busy={pendingAction === "logout"}
              onClick={logout}
            >
              Sair
            </Button>
          </div>
          <CalendarPoc
            key={user.id}
            blocked={isBusy}
            busy={pendingAction === "calendar-poc"}
            onStart={startCalendar}
          />
        </section>
      )}
      {view === "methods" && (
        <AccountMethods
          methods={methods}
          isGoogleEnabled={isGoogleEnabled}
          isBusy={isBusy}
          pendingAction={pendingAction}
          secondsUntilResend={secondsUntilResend}
          onRemove={removeMethod}
          onLinkGoogle={linkGoogle}
          onLinkEmail={linkEmail}
        />
      )}
      {view === "devices" && (
        <ConnectedDevices
          sessions={sessions}
          isBusy={isBusy}
          pendingAction={pendingAction}
          onRevoke={revokeSession}
          onRefresh={refreshSessions}
        />
      )}
      <Snackbar message={notice} onDismiss={dismissNotice} />
    </Layout>
  );
}
