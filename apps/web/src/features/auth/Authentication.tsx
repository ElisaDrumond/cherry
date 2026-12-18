import { Button } from "../../shared/ui/Button";
import { AccountMethods } from "../account/AccountMethods";
import { ConnectedDevices } from "../account/ConnectedDevices";
import { ConfirmEmailPanel } from "./ConfirmEmailPanel";
import { SignInForm } from "./SignInForm";
import { CalendarPoc } from "../calendar/CalendarPoc";
import { AreasPanel } from "../planning/AreasPanel";
import { Layout } from "../../shared/layouts/Layout";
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
  const {
    user,
    endSession,
    methods,
    sessions,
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
    logout,
    removeMethod,
    linkGoogle,
    linkEmail,
    startCalendar,
    revokeSession,
    refreshSessions,
  } = useAuthentication();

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

  return (
    <Layout
      isAuthenticated={user !== null && !token}
      connection={connection}
      connectionMessage={connectionMessage}
    >
      <section aria-labelledby="auth-title" className="cherry-stack">
        <div>
          <p className="cherry-eyebrow cherry-muted">
            {token
              ? "Acesso seguro"
              : user
                ? "Identidade e segurança"
                : "Seu tempo, do seu jeito"}
          </p>
          <h1 id="auth-title" className="cherry-heading">
            {token
              ? "Confirme sua entrada"
              : user
                ? "Sua conta"
                : "Entre na Cherry"}
          </h1>
          <p className="cherry-muted">
            {token
              ? "Só mais um passo para continuar com segurança."
              : user
                ? "Gerencie seus métodos de entrada e sessões."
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
        ) : !user ? (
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
        ) : (
          <>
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
            <CalendarPoc
              key={user.id}
              blocked={isBusy}
              busy={pendingAction === "calendar-poc"}
              onStart={startCalendar}
            />
            <ConnectedDevices
              sessions={sessions}
              isBusy={isBusy}
              pendingAction={pendingAction}
              onRevoke={revokeSession}
              onRefresh={refreshSessions}
            />
            <AreasPanel key={user.id} onSessionEnded={endSession} />
          </>
        )}
      </section>
      <Snackbar message={notice} onDismiss={dismissNotice} />
    </Layout>
  );
}
