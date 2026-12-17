import { useCallback, useEffect, useRef, useState } from "react";
import * as api from "./auth-api";
import { AuthError, request } from "../../shared/api/http";
import { Button } from "../../shared/ui/Button";
import { AccountMethods } from "../account/AccountMethods";
import { ConnectedDevices } from "../account/ConnectedDevices";
import { ConfirmEmailPanel } from "./ConfirmEmailPanel";
import { SignInForm } from "./SignInForm";
import { CalendarPoc } from "../calendar/CalendarPoc";
import { Layout } from "../../shared/layouts/Layout";
import { Snackbar } from "../../shared/ui/Snackbar";
import {
  clearEmailCooldown,
  nextEmailCooldown,
  readEmailCooldown,
  remainingSeconds,
  saveEmailCooldown,
} from "./email-cooldown";

type AuthenticationProps = {
  connection: "loading" | "connected" | "unavailable";
  connectionMessage: string;
};

export function Authentication({
  connection,
  connectionMessage,
}: AuthenticationProps) {
  const [user, setUser] = useState<Awaited<
    ReturnType<typeof api.profile>
  > | null>(null);
  const [methods, setMethods] = useState<
    Awaited<ReturnType<typeof api.methods>>
  >([]);
  const [sessions, setSessions] = useState<
    Awaited<ReturnType<typeof api.sessions>>
  >([]);
  const [isGoogleEnabled, setIsGoogleEnabled] = useState(false);
  const [isChecking, setIsChecking] = useState(true);
  const [sessionEnded, setSessionEnded] = useState(false);
  const [invalidLink, setInvalidLink] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const actionLock = useRef(false);
  const isBusy = isChecking || pendingAction !== null;
  const [notice, setNotice] = useState("");
  const dismissNotice = useCallback(() => setNotice(""), []);
  const [email, setEmail] = useState("");
  const [emailCooldown, setEmailCooldown] = useState(readEmailCooldown);
  const [cooldownNow, setCooldownNow] = useState(Date.now);
  const secondsUntilResend = remainingSeconds(emailCooldown, cooldownNow);

  useEffect(() => {
    if (!emailCooldown) return;
    const tick = () => setCooldownNow(Date.now());
    const interval = window.setInterval(() => {
      tick();
      if (remainingSeconds(emailCooldown, Date.now()) === 0)
        window.clearInterval(interval);
    }, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [emailCooldown]);

  function startEmailCooldown() {
    const now = Date.now();
    const next = nextEmailCooldown(emailCooldown, now);
    saveEmailCooldown(next);
    setEmailCooldown(next);
    setCooldownNow(now);
  }
  const [message, setMessage] = useState("");
  const [hasError, setHasError] = useState(false);
  const [didGoogleFail] = useState(() =>
    new URLSearchParams(window.location.search).has("authError"),
  );
  const [linkIntent] = useState(
    () =>
      new URLSearchParams(window.location.hash.slice(1)).get("purpose") ===
      "link",
  );
  const [token, setToken] = useState(() =>
    window.location.pathname === "/auth/confirm"
      ? new URLSearchParams(window.location.hash.slice(1)).get("token")
      : null,
  );

  const endSession = useCallback(() => {
    setUser(null);
    setMethods([]);
    setSessions([]);
    setNotice("");
    setMessage("");
    setHasError(false);
    setSessionEnded(true);
  }, []);

  async function refresh() {
    const next = await api.profile();
    const [nextMethods, nextSessions] = await Promise.all([
      api.methods(),
      api.sessions(),
    ]);
    setUser(next);
    setMethods(nextMethods);
    setSessions(nextSessions);
  }

  useEffect(() => {
    window.history.replaceState(null, "", window.location.pathname);
    let isActive = true;
    Promise.all([
      api.profile().catch((error: unknown) => {
        if (error instanceof AuthError && error.status === 401) return null;
        throw error;
      }),
      api.capabilities(),
    ])
      .then(async ([nextUser, google]) => {
        const [nextMethods, nextSessions] = nextUser
          ? await Promise.all([api.methods(), api.sessions()])
          : [[], []];
        if (isActive) {
          setUser(nextUser);
          setMethods(nextMethods);
          setSessions(nextSessions);
          setIsGoogleEnabled(google);
          if (didGoogleFail) {
            setHasError(true);
            setMessage(
              "Não foi possível entrar ou vincular com Google. Tente novamente com um método já vinculado.",
            );
          }
        }
      })
      .catch(() => {
        if (isActive) {
          setHasError(true);
          setMessage(
            "Não foi possível consultar a sessão. Verifique a conexão e recarregue.",
          );
        }
      })
      .finally(() => {
        if (isActive) setIsChecking(false);
      });
    return () => {
      isActive = false;
    };
  }, [didGoogleFail]);

  const userId = user?.id;
  useEffect(() => {
    if (!userId || token || isBusy || sessionEnded) return;
    let active = true;
    let checking = false;

    async function verifySession() {
      if (
        !active ||
        checking ||
        actionLock.current ||
        document.visibilityState !== "visible"
      )
        return;
      checking = true;
      try {
        await api.profile();
      } catch (error) {
        if (
          active &&
          !actionLock.current &&
          error instanceof AuthError &&
          error.status === 401
        )
          endSession();
      } finally {
        checking = false;
      }
    }

    const timer = window.setInterval(() => void verifySession(), 30000);
    const check = () => void verifySession();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [userId, token, isBusy, sessionEnded, endSession]);

  async function run(key: string, action: () => Promise<void>) {
    if (isChecking || actionLock.current) return;
    actionLock.current = true;
    setPendingAction(key);
    setMessage("");
    setNotice("");
    setHasError(false);
    let navigating = false;
    try {
      await action();
      navigating =
        key === "google" || key === "link-google" || key === "calendar-poc";
    } catch (error) {
      if (
        user &&
        key !== "confirm" &&
        error instanceof AuthError &&
        error.status === 401
      ) {
        endSession();
      } else if (
        key === "confirm" &&
        error instanceof AuthError &&
        error.status === 401
      ) {
        setToken(null);
        setInvalidLink(true);
        window.history.replaceState(null, "", "/");
      } else {
        setHasError(true);
        setMessage(
          error instanceof Error ? error.message : "Não foi possível concluir.",
        );
      }
    } finally {
      if (!navigating) {
        actionLock.current = false;
        setPendingAction(null);
      }
    }
  }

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
          <Button fullWidth onClick={() => setInvalidLink(false)}>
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
          <Button fullWidth onClick={() => setSessionEnded(false)}>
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
            onConfirm={() =>
              void run("confirm", async () => {
                await request("/auth/email/confirm", "POST", {
                  token,
                  link: linkIntent,
                });
                if (!linkIntent) {
                  clearEmailCooldown();
                  setEmailCooldown(null);
                }
                setToken(null);
                window.history.replaceState(null, "", "/");
                await refresh();
                setNotice("E-mail confirmado. Sua sessão está ativa.");
              })
            }
            onCancel={() => {
              setToken(null);
              setMessage("");
              setHasError(false);
              window.history.replaceState(null, "", "/");
            }}
          />
        ) : !user ? (
          <SignInForm
            email={email}
            isGoogleEnabled={isGoogleEnabled}
            isBusy={isBusy}
            pendingAction={pendingAction}
            secondsUntilResend={secondsUntilResend}
            hasEmailCooldown={emailCooldown !== null}
            onEmailChange={setEmail}
            onGoogle={() => void run("google", () => api.google())}
            onRequestEmail={() => {
              if (remainingSeconds(emailCooldown, Date.now()) > 0) return;
              void run("request-email", async () => {
                await request("/auth/email/request", "POST", { email });
                startEmailCooldown();
                setMessage(
                  "Se o endereço puder ser utilizado, você receberá um link de confirmação. Confira também o spam.",
                );
              });
            }}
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
                onClick={() =>
                  void run("logout", async () => {
                    await request("/auth/logout", "POST");
                    setUser(null);
                    setNotice("Você saiu da Cherry.");
                  })
                }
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
              onRemove={(id) =>
                void run(`remove:${id}`, async () => {
                  await request(
                    `/auth/methods/${encodeURIComponent(id)}`,
                    "DELETE",
                  );
                  await refresh();
                  setNotice("Método removido.");
                })
              }
              onLinkGoogle={() =>
                void run("link-google", () => api.google(true))
              }
              onLinkEmail={() => {
                if (remainingSeconds(emailCooldown, Date.now()) > 0) return;
                void run("link-email", async () => {
                  await request("/auth/link/email", "POST");
                  startEmailCooldown();
                  setMessage(
                    "Confirme o link enviado ao e-mail da conta para vincular este método.",
                  );
                });
              }}
            />
            <CalendarPoc
              key={user.id}
              blocked={isBusy}
              busy={pendingAction === "calendar-poc"}
              onStart={(action) => void run("calendar-poc", action)}
            />
            <ConnectedDevices
              sessions={sessions}
              isBusy={isBusy}
              pendingAction={pendingAction}
              onRevoke={(id, isCurrent) =>
                void run(`revoke:${id}`, async () => {
                  await request(
                    `/auth/sessions/${encodeURIComponent(id)}`,
                    "DELETE",
                  );
                  if (isCurrent) {
                    setUser(null);
                    setNotice("Sessão revogada. Entre novamente.");
                  } else {
                    await refresh();
                    setNotice("Sessão revogada.");
                  }
                })
              }
              onRefresh={() => void run("refresh", refresh)}
            />
          </>
        )}
      </section>
      <Snackbar message={notice} onDismiss={dismissNotice} />
    </Layout>
  );
}
