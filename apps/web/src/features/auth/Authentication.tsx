import { Button } from "../../shared/ui/Button";
import { ConfirmEmailPanel } from "./ConfirmEmailPanel";
import { SignInForm } from "./SignInForm";
import { Layout } from "../../shared/layouts/Layout";
import { Snackbar } from "../../shared/ui/Snackbar";
import { Workspace } from "../workspace/Workspace";
import { useAuthentication } from "./useAuthentication";

type AuthenticationProps = {
  connectionError: string;
};

export function Authentication({ connectionError }: AuthenticationProps) {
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
      <Layout connectionError={connectionError}>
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
      <Layout connectionError={connectionError}>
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
      <Layout isChecking connectionError={connectionError}>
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
      <Workspace key={user.id} auth={auth} connectionError={connectionError} />
    );
  }

  return (
    <Layout connectionError={connectionError}>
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
