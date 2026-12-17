import { useCallback, useEffect, useRef, useState } from "react";
import * as api from "./auth-api";
import { AuthError, request } from "../../shared/api/http";
import { Button } from "../../shared/ui/Button";
import { CalendarPoc } from "../calendar/CalendarPoc";
import { Layout } from "../../shared/layouts/Layout";
import { Snackbar } from "../../shared/ui/Snackbar";
import {
  clearEmailCooldown,
  formatCooldown,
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
          <div className="cherry-panel">
            <p>
              Confirme para utilizar o link recebido por e-mail. Ele expira em
              15 minutos e pode ser usado uma vez.
            </p>
            {linkIntent && !user && (
              <p className="cherry-muted">
                Entre com um método já vinculado e solicite novamente o link de
                vinculação.
              </p>
            )}
            <Button
              fullWidth
              disabled={linkIntent && !user}
              blocked={isBusy}
              busy={pendingAction === "confirm"}
              onClick={() =>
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
            >
              {linkIntent
                ? "Confirmar e vincular e-mail à minha conta"
                : "Confirmar entrada"}
            </Button>
            <Button
              variant="secondary"
              fullWidth
              blocked={isBusy}
              onClick={() => {
                setToken(null);
                setMessage("");
                setHasError(false);
                window.history.replaceState(null, "", "/");
              }}
            >
              Cancelar
            </Button>
          </div>
        ) : !user ? (
          <>
            <Button
              variant="google"
              fullWidth
              disabled={!isGoogleEnabled}
              blocked={isBusy}
              busy={pendingAction === "google"}
              onClick={() => void run("google", () => api.google())}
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
                if (remainingSeconds(emailCooldown, Date.now()) > 0) return;
                void run("request-email", async () => {
                  await request("/auth/email/request", "POST", { email });
                  startEmailCooldown();
                  setMessage(
                    "Se o endereço puder ser utilizado, você receberá um link de confirmação. Confira também o spam.",
                  );
                });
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
                onChange={(event) => setEmail(event.target.value)}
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
                  : emailCooldown
                    ? "Reenviar link de entrada"
                    : "Receber link de entrada"}
              </Button>
            </form>
            <p className="cherry-muted">
              Seus métodos de entrada precisam ser vinculados por você. Entrar
              com Google não conecta sua agenda.
            </p>
          </>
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
                      onClick={() =>
                        void run(`remove:${method.id}`, async () => {
                          await request(
                            `/auth/methods/${encodeURIComponent(method.id)}`,
                            "DELETE",
                          );
                          await refresh();
                          setNotice("Método removido.");
                        })
                      }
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
                  onClick={() =>
                    void run("link-google", () => api.google(true))
                  }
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
                  onClick={() => {
                    if (remainingSeconds(emailCooldown, Date.now()) > 0) return;
                    void run("link-email", async () => {
                      await request("/auth/link/email", "POST");
                      startEmailCooldown();
                      setMessage(
                        "Confirme o link enviado ao e-mail da conta para vincular este método.",
                      );
                    });
                  }}
                >
                  {secondsUntilResend > 0
                    ? `Reenviar em ${formatCooldown(secondsUntilResend)}`
                    : "Vincular e-mail"}
                </Button>
              )}
            </section>
            <CalendarPoc
              key={user.id}
              blocked={isBusy}
              busy={pendingAction === "calendar-poc"}
              onStart={(action) => void run("calendar-poc", action)}
            />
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
                      onClick={() =>
                        void run(`revoke:${session.id}`, async () => {
                          await request(
                            `/auth/sessions/${encodeURIComponent(session.id)}`,
                            "DELETE",
                          );
                          if (session.isCurrent) {
                            setUser(null);
                            setNotice("Sessão revogada. Entre novamente.");
                          } else {
                            await refresh();
                            setNotice("Sessão revogada.");
                          }
                        })
                      }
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
                onClick={() => void run("refresh", refresh)}
              >
                Atualizar estado da sessão
              </Button>
            </section>
          </>
        )}
      </section>
      <Snackbar message={notice} onDismiss={dismissNotice} />
    </Layout>
  );
}
