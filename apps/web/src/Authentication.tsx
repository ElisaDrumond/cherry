import { useEffect, useState } from "react";
import * as api from "./auth-api";

export function Authentication() {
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
          if (didGoogleFail)
            setMessage(
              "Não foi possível entrar ou vincular com Google. Tente novamente com um método já vinculado.",
            );
        }
      })
      .catch(() => {
        if (isActive)
          setMessage(
            "Não foi possível consultar a sessão. Verifique a conexão e recarregue.",
          );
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
    try {
      await action();
    } catch (error) {
      if (error instanceof api.AuthError && error.status === 401) setUser(null);
      setMessage(
        error instanceof Error ? error.message : "Não foi possível concluir.",
      );
    } finally {
      setIsBusy(false);
    }
  }

  const button =
    "rounded border border-[#451322] px-4 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#451322] disabled:opacity-50 disabled:cursor-not-allowed";
  return (
    <section aria-labelledby="auth-title" className="mt-8 space-y-5">
      <h2 id="auth-title" className="font-serif text-2xl">
        {user ? "Sua conta" : "Entre na Cherry"}
      </h2>
      <p role="status" aria-live="polite" className="min-h-6">
        {isBusy ? "Aguarde…" : message}
      </p>
      {token && (
        <div className="space-y-3 rounded border border-[#451322] p-4">
          <p>
            Confirme para utilizar o link recebido por e-mail. Ele expira em 15
            minutos e pode ser usado uma vez.
          </p>
          <button
            className={button}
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
          </button>
          <button
            className={`${button} ml-2`}
            disabled={isBusy}
            onClick={() => {
              setToken(null);
              window.history.replaceState(null, "", "/");
            }}
          >
            Cancelar
          </button>
        </div>
      )}
      {!user ? (
        <>
          <button
            className={button}
            disabled={isBusy || !isGoogleEnabled}
            onClick={() => void run(() => api.google())}
          >
            Entrar com Google
          </button>
          {!isGoogleEnabled && (
            <p className="text-sm">Login Google indisponível neste ambiente.</p>
          )}
          <form
            className="space-y-3"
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
            <label htmlFor="login-email" className="block">
              Seu e-mail
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="block w-full rounded border border-[#451322] bg-white p-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#451322]"
            />
            <button className={button} disabled={isBusy}>
              Receber link de entrada
            </button>
          </form>
          <p className="text-sm">
            Seus métodos de entrada precisam ser vinculados por você. Entrar com
            Google não conecta sua agenda.
          </p>
        </>
      ) : (
        <>
          <p>
            Sessão ativa: <strong className="break-all">{user.email}</strong>
          </p>
          <button
            className={button}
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
          </button>
          <h3 className="text-lg font-medium">Métodos de entrada</h3>
          <p className="text-sm">
            Para vincular, remover ou revogar, entre novamente há menos de cinco
            minutos. Use “Sair” e um método já vinculado.
          </p>
          <ul className="space-y-3">
            {methods.map((method) => (
              <li
                key={method.id}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <span>
                  {method.provider === "email" ? "Link por e-mail" : "Google"}
                </span>
                <button
                  className={button}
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
                </button>
              </li>
            ))}
          </ul>
          {!methods.some((method) => method.provider === "google") && (
            <button
              className={button}
              disabled={isBusy || !isGoogleEnabled}
              onClick={() => void run(() => api.google(true))}
            >
              Vincular Google
            </button>
          )}
          {!methods.some((method) => method.provider === "email") && (
            <button
              className={button}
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
            </button>
          )}
          <h3 className="text-lg font-medium">Sessões ativas</h3>
          <ul className="space-y-3">
            {sessions.map((session) => (
              <li key={session.id} className="space-y-2">
                <p>
                  {session.isCurrent ? "Esta sessão" : "Outra sessão"} · expira{" "}
                  {new Date(session.expiresAt).toLocaleString("pt-BR")}
                </p>
                <button
                  className={button}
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
                </button>
              </li>
            ))}
          </ul>
          <button
            className={button}
            disabled={isBusy}
            onClick={() => void run(refresh)}
          >
            Atualizar estado da sessão
          </button>
        </>
      )}
    </section>
  );
}
