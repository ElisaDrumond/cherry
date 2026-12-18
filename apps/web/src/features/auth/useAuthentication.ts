import { useCallback, useEffect, useRef, useState } from "react";
import * as api from "./auth-api";
import { AuthError, request } from "../../shared/api/http";
import { useEmailCooldown } from "./useEmailCooldown";

export function useAuthentication() {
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
  const {
    hasEmailCooldown,
    secondsUntilResend,
    canRequestEmail,
    startEmailCooldown,
    resetEmailCooldown,
  } = useEmailCooldown();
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

  function confirmEmail() {
    if (!token) return;
    void run("confirm", async () => {
      await request("/auth/email/confirm", "POST", {
        token,
        link: linkIntent,
      });
      if (!linkIntent) resetEmailCooldown();
      setToken(null);
      window.history.replaceState(null, "", "/");
      await refresh();
      setNotice("E-mail confirmado. Sua sessão está ativa.");
    });
  }

  function cancelConfirmation() {
    setToken(null);
    setMessage("");
    setHasError(false);
    window.history.replaceState(null, "", "/");
  }

  function requestEmail() {
    if (!canRequestEmail()) return;
    void run("request-email", async () => {
      await request("/auth/email/request", "POST", { email });
      startEmailCooldown();
      setMessage(
        "Se o endereço puder ser utilizado, você receberá um link de confirmação. Confira também o spam.",
      );
    });
  }

  function logout() {
    void run("logout", async () => {
      await request("/auth/logout", "POST");
      setUser(null);
      setNotice("Você saiu da Cherry.");
    });
  }

  function removeMethod(id: string) {
    void run(`remove:${id}`, async () => {
      await request(`/auth/methods/${encodeURIComponent(id)}`, "DELETE");
      await refresh();
      setNotice("Método removido.");
    });
  }

  function linkEmail() {
    if (!canRequestEmail()) return;
    void run("link-email", async () => {
      await request("/auth/link/email", "POST");
      startEmailCooldown();
      setMessage(
        "Confirme o link enviado ao e-mail da conta para vincular este método.",
      );
    });
  }

  function revokeSession(id: string, isCurrent: boolean) {
    void run(`revoke:${id}`, async () => {
      await request(`/auth/sessions/${encodeURIComponent(id)}`, "DELETE");
      if (isCurrent) {
        setUser(null);
        setNotice("Sessão revogada. Entre novamente.");
      } else {
        await refresh();
        setNotice("Sessão revogada.");
      }
    });
  }

  return {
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
    showNotice: setNotice,
    email,
    setEmail,
    hasEmailCooldown,
    secondsUntilResend,
    message,
    hasError,
    linkIntent,
    token,
    dismissInvalidLink: () => setInvalidLink(false),
    dismissSessionEnded: () => setSessionEnded(false),
    confirmEmail,
    cancelConfirmation,
    requestEmail,
    signInGoogle: () => void run("google", () => api.google()),
    logout,
    removeMethod,
    linkGoogle: () => void run("link-google", () => api.google(true)),
    linkEmail,
    startCalendar: (action: () => Promise<void>) =>
      void run("calendar-poc", action),
    revokeSession,
    refreshSessions: () => void run("refresh", refresh),
  };
}
