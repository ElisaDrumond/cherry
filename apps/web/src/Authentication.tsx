import { useEffect, useState } from "react";
import * as api from "./auth-api";
import { Button } from "./Button";
import { Layout } from "./Layout";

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
  const [isBusy, setIsBusy] = useState(true);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [hasError, setHasError] = useState(false);
  const [didGoogleFail] = useState(() =>
    new URLSearchParams(window.location.search).has("authError"),
  );
  const [token, setToken] = useState(() =>
    window.location.pathname === "/auth/confirm"
      ? new URLSearchParams(window.location.hash.slice(1)).get("token")
      : null,
  );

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
        if (error instanceof api.AuthError && error.status === 401) return null;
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
        if (isActive) setIsBusy(false);
      });
    return () => {
      isActive = false;
    };
  }, [didGoogleFail]);

  async function run(action: () => Promise<void>) {
    setIsBusy(true);
    setMessage("");
    setHasError(false);
    try {
      await action();
    } catch (error) {
      setHasError(true);
      if (error instanceof api.AuthError && error.status === 401) setUser(null);
      setMessage(
        error instanceof Error ? error.message : "Não foi possível concluir.",
      );
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <Layout
      isAuthenticated={user !== null}
      connection={connection}
      connectionMessage={connectionMessage}
    >
      <section aria-labelledby="auth-title" className="cherry-stack">
        <div>
          <p className="cherry-eyebrow cherry-muted">
            {user ? "Identidade e segurança" : "Seu tempo, do seu jeito"}
          </p>
          <h1 id="auth-title" className="cherry-heading">
            {user ? "Sua conta" : "Entre na Cherry"}
          </h1>
          <p className="cherry-muted">
            {user
              ? "Gerencie seus métodos de entrada e sessões."
              : "Comece com seu Google ou receba um link por e-mail."}
          </p>
        </div>
        <p
          role="status"
          aria-live="polite"
          className={`cherry-feedback${hasError ? " cherry-feedback--error" : ""}`}
        >
          {isBusy ? "Aguarde…" : message}
        </p>
        {token && (
          <div className="cherry-panel">
            <p>
              Confirme para utilizar o link recebido por e-mail. Ele expira em 15
              minutos e pode ser usado uma vez.
            </p>
            <Button
              variant="secondary"
              disabled={isBusy}
              onClick={() =>
                void run(async () => {
                  await api.request("/auth/email/confirm", "POST", {
                    token,
                    link: Boolean(user),
                  });
                  setToken(null);
                  window.history.replaceState(null, "", "/");
                  await refresh();
                  setMessage("E-mail confirmado. Sua sessão está ativa.");
                })
              }
            >
              {user
                ? "Confirmar e vincular e-mail à minha conta"
                : "Confirmar entrada"}
            </Button>
            <Button
              variant="secondary"
              disabled={isBusy}
              onClick={() => {
                setToken(null);
                window.history.replaceState(null, "", "/");
              }}
            >
              Cancelar
            </Button>
          </div>
        )}
        {!user ? (
          <>
            <Button
              variant="google"
              fullWidth
              disabled={isBusy || !isGoogleEnabled}
              onClick={() => void run(() => api.google())}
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
                void run(async () => {
                  await api.request("/auth/email/request", "POST", { email });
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
              <Button type="submit" fullWidth disabled={isBusy}>
                Receber link de entrada
              </Button>
            </form>
            <p className="cherry-muted">
              Seus métodos de entrada precisam ser vinculados por você. Entrar com
              Google não conecta sua agenda.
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
                disabled={isBusy}
                onClick={() =>
                  void run(async () => {
                    await api.request("/auth/logout", "POST");
                    setUser(null);
                    setMessage("Você saiu da Cherry.");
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
              <h2 id="methods-title" className="cherry-subheading">Métodos de entrada</h2>
              <p className="cherry-muted">
                Para vincular, remover ou revogar, entre novamente há menos de cinco
                minutos. Use “Sair” e um método já vinculado.
              </p>
              <ul className="cherry-record-list">
                {methods.map((method) => (
                  <li key={method.id} className="cherry-record">
                    <span>
                      {method.provider === "email" ? "Link por e-mail" : "Google"}
                    </span>
                    <Button
                      variant="secondary"
                      disabled={isBusy || methods.length < 2}
                      onClick={() =>
                        void run(async () => {
                          await api.request(
                            `/auth/methods/${encodeURIComponent(method.id)}`,
                            "DELETE",
                          );
                          await refresh();
                          setMessage("Método removido.");
                        })
                      }
                    >
                      Remover {method.provider === "email" ? "e-mail" : "Google"}
                    </Button>
                  </li>
                ))}
              </ul>
              {!methods.some((method) => method.provider === "google") && (
                <Button
                  variant="secondary"
                  disabled={isBusy || !isGoogleEnabled}
                  onClick={() => void run(() => api.google(true))}
                >
                  Vincular Google
                </Button>
              )}
              {!methods.some((method) => method.provider === "email") && (
                <Button
                  variant="secondary"
                  disabled={isBusy}
                  onClick={() =>
                    void run(async () => {
                      await api.request("/auth/link/email", "POST");
                      setMessage(
                        "Confirme o link enviado ao e-mail da conta para vincular este método.",
                      );
                    })
                  }
                >
                  Vincular e-mail
                </Button>
              )}
            </section>
            <section
            id="auth-sessions"
            className="cherry-panel"
            aria-labelledby="sessions-title"
          >
              <h2 id="sessions-title" className="cherry-subheading">Sessões ativas</h2>
              <p className="cherry-muted">Revise onde sua conta está conectada. Revogar uma sessão exige uma nova entrada naquele acesso.</p>
              {sessions.length === 0 && <p className="cherry-feedback">Nenhuma sessão retornada. Atualize o estado para consultar novamente.</p>}
              <ul className="cherry-record-list">
                {sessions.map((session) => (
                  <li key={session.id} className="cherry-record">
                    <div>
                      {session.isCurrent ? <span className="cherry-status-label">Esta sessão</span> : <strong>Outra sessão</strong>}
                      <time dateTime={session.expiresAt}>Expira: {new Date(session.expiresAt).toLocaleString("pt-BR")}</time>
                    </div>
                    <Button
                      variant="secondary"
                      disabled={isBusy}
                      onClick={() =>
                        void run(async () => {
                          await api.request(
                            `/auth/sessions/${encodeURIComponent(session.id)}`,
                            "DELETE",
                          );
                          if (session.isCurrent) {
                            setUser(null);
                            setMessage("Sessão revogada. Entre novamente.");
                          } else {
                            await refresh();
                            setMessage("Sessão revogada.");
                          }
                        })
                      }
                    >
                      Revogar {session.isCurrent ? "esta sessão" : "outra sessão"}
                    </Button>
                  </li>
                ))}
              </ul>
              <Button
                variant="secondary"
                disabled={isBusy}
                onClick={() => void run(refresh)}
              >
                Atualizar estado da sessão
              </Button>
            </section>
          </>
        )}
      </section>
    </Layout>
  );
}
