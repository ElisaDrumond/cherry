import { useCallback, useEffect, useRef, useState } from "react";
import {
  PENDING_ACTION_KEY,
  clearPendingAction,
  savePendingAction,
  takePendingAction,
} from "../account/pending-account-action";
import type { AccountAction } from "../account/pending-account-action";
import * as api from "./auth-api";
import { AuthError, request } from "../../shared/api/http";
import { useEmailCooldown } from "./useEmailCooldown";

// The API accepts sensitive actions only this long after signing in.
const RECENT_SIGN_IN = 300_000;

function signedInRecently(
  sessions: Awaited<ReturnType<typeof api.sessions>>,
): boolean {
  const current = sessions.find(({ isCurrent }) => isCurrent);
  return (
    typeof current?.createdAt === "string" &&
    Date.now() - Date.parse(current.createdAt) < RECENT_SIGN_IN
  );
}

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
  const [reauthentication, setReauthentication] =
    useState<AccountAction | null>(null);
  const [reauthenticationSent, setReauthenticationSent] = useState(false);
  const [resumedAction, setResumedAction] = useState<AccountAction | null>(
    null,
  );
  const clearResumedAction = useCallback(() => setResumedAction(null), []);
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

  const [openedFromLink] = useState(token !== null);

  const endSession = useCallback(() => {
    setUser(null);
    setMethods([]);
    setSessions([]);
    setNotice("");
    setMessage("");
    setHasError(false);
    setReauthentication(null);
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
    return next;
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
          // Coming back from Google; a plain reload, or a link still to be
          // confirmed, leaves the action waiting.
          if (nextUser && !openedFromLink && signedInRecently(nextSessions))
            setResumedAction(takePendingAction(nextUser.id, Date.now()));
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
  }, [didGoogleFail, openedFromLink]);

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

  async function run(
    key: string,
    action: () => Promise<void>,
    accountAction?: AccountAction,
  ) {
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
      } else if (
        accountAction &&
        error instanceof AuthError &&
        error.code === "REAUTHENTICATION_REQUIRED"
      ) {
        setReauthenticationSent(false);
        setReauthentication(accountAction);
      } else if (
        error instanceof AuthError &&
        error.code === "LAST_METHOD_REQUIRED"
      ) {
        setHasError(true);
        setMessage(
          "Mantenha pelo menos um método vinculado para conseguir entrar.",
        );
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
      const { id } = await refresh();
      if (!linkIntent) setResumedAction(takePendingAction(id, Date.now()));
      setNotice("E-mail confirmado. Sua sessão está ativa.");
    });
  }

  function reauthenticateByGoogle() {
    if (!user || !reauthentication) return;
    savePendingAction(user.id, reauthentication, Date.now());
    void run("google", () => api.google());
  }

  async function reauthenticateByEmail() {
    if (!user || !reauthentication || !canRequestEmail()) return;
    savePendingAction(user.id, reauthentication, Date.now());
    await run("request-email", async () => {
      await request("/auth/email/request", "POST", { email: user.email });
      startEmailCooldown();
      setReauthenticationSent(true);
    });
  }

  function cancelReauthentication() {
    clearPendingAction();
    setReauthentication(null);
    setMessage("");
    setHasError(false);
  }

  // The link of the e-mail continued the action in another tab.
  useEffect(() => {
    if (!reauthenticationSent || !reauthentication) return;
    function onStorage(event: StorageEvent) {
      if (event.key !== PENDING_ACTION_KEY || event.newValue !== null) return;
      setReauthentication(null);
      void run("refresh", async () => void (await refresh()));
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  });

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
      setNotice("Você saiu do Cherry.");
    });
  }

  function removeMethod(id: string) {
    return run(
      `remove:${id}`,
      async () => {
        await request(`/auth/methods/${encodeURIComponent(id)}`, "DELETE");
        await refresh();
        setNotice("Método removido.");
      },
      { kind: "remove-method", targetId: id },
    );
  }

  async function linkEmail() {
    if (!canRequestEmail()) return;
    await run(
      "link-email",
      async () => {
        await request("/auth/link/email", "POST");
        startEmailCooldown();
        setMessage(
          "Confirme o link enviado ao e-mail da conta para vincular este método.",
        );
      },
      { kind: "link-email" },
    );
  }

  function revokeSession(id: string, isCurrent: boolean) {
    return run(
      `revoke:${id}`,
      async () => {
        await request(`/auth/sessions/${encodeURIComponent(id)}`, "DELETE");
        if (isCurrent) {
          setUser(null);
          setNotice("Sessão revogada. Entre novamente.");
        } else {
          await refresh();
          setNotice("Sessão revogada.");
        }
      },
      { kind: "revoke-session", targetId: id },
    );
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
    linkGoogle: () =>
      void run("link-google", () => api.google(true), { kind: "link-google" }),
    reauthentication,
    reauthenticationSent,
    reauthenticateByGoogle,
    reauthenticateByEmail,
    cancelReauthentication,
    resumedAction,
    clearResumedAction,
    linkEmail,
    startCalendar: (action: () => Promise<void>) =>
      void run("calendar-poc", action),
    revokeSession,
    refreshSessions: () =>
      void run("refresh", async () => void (await refresh())),
  };
}
