// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  PENDING_ACTION_KEY,
  savePendingAction,
} from "../account/pending-account-action";
import { useAuthentication } from "./useAuthentication";

const removal = { kind: "remove-method", targetId: "google-id" } as const;
let sent: { method: string; path: string; body?: string }[];
let userId: string;
let signedInAt: string;
let respond: (method: string, path: string) => Response | undefined;

beforeEach(() => {
  sent = [];
  userId = "user-1";
  signedInAt = new Date(Date.now() - 3_600_000).toISOString();
  respond = () => undefined;
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const path = url.replace("/api/v1", "");
      const method = init.method ?? "GET";
      if (method !== "GET")
        sent.push({ method, path, body: init.body as string | undefined });
      const custom = respond(method, path);
      if (custom) return custom;
      if (path === "/me")
        return Response.json({ id: userId, email: "ana@example.invalid" });
      if (path === "/auth/capabilities") return Response.json({ google: true });
      if (path === "/auth/methods")
        return Response.json([
          { id: "google-id", provider: "google" },
          { id: "email-id", provider: "email" },
        ]);
      if (path === "/auth/sessions")
        return Response.json([
          {
            id: "session-1",
            createdAt: signedInAt,
            expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
            isCurrent: true,
          },
        ]);
      return Response.json({});
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function refuse(code: string) {
  respond = (method, path) =>
    method === "DELETE" || path.startsWith("/auth/link/")
      ? Response.json({ message: code }, { status: 403 })
      : undefined;
}

async function signedIn() {
  const view = renderHook(() => useAuthentication());
  await waitFor(() => expect(view.result.current.isChecking).toBe(false));
  return view.result;
}

test("a 403 REAUTHENTICATION_REQUIRED asks for a new sign-in", async () => {
  refuse("REAUTHENTICATION_REQUIRED");
  const auth = await signedIn();
  await act(() => auth.current.removeMethod("google-id"));
  expect(auth.current.reauthentication).toEqual(removal);
  expect(auth.current.message).toBe("");

  act(() => auth.current.cancelReauthentication());
  expect(auth.current.reauthentication).toBeNull();

  await act(() => auth.current.revokeSession("session-1", true));
  expect(auth.current.reauthentication).toEqual({
    kind: "revoke-session",
    targetId: "session-1",
  });
  await act(() => auth.current.linkEmail());
  expect(auth.current.reauthentication).toEqual({ kind: "link-email" });
});

test("LAST_METHOD_REQUIRED never asks for a new sign-in", async () => {
  refuse("LAST_METHOD_REQUIRED");
  const auth = await signedIn();
  await act(() => auth.current.removeMethod("google-id"));
  expect(auth.current.reauthentication).toBeNull();
  expect(auth.current.hasError).toBe(true);
  expect(auth.current.message).toContain("pelo menos um método");
});

test("signing in by e-mail keeps the action for the tab of the link", async () => {
  refuse("REAUTHENTICATION_REQUIRED");
  const auth = await signedIn();
  await act(() => auth.current.removeMethod("google-id"));
  await act(() => auth.current.reauthenticateByEmail());
  expect(sent.at(-1)).toEqual({
    method: "POST",
    path: "/auth/email/request",
    body: JSON.stringify({ email: "ana@example.invalid" }),
  });
  expect(auth.current.reauthenticationSent).toBe(true);
  expect(localStorage.getItem(PENDING_ACTION_KEY)).toContain("google-id");

  // The other tab takes the action, so this window has nothing left to ask.
  localStorage.removeItem(PENDING_ACTION_KEY);
  await act(async () => {
    window.dispatchEvent(
      new StorageEvent("storage", { key: PENDING_ACTION_KEY, newValue: null }),
    );
  });
  expect(auth.current.reauthentication).toBeNull();
});

test("cancelling forgets the action", async () => {
  refuse("REAUTHENTICATION_REQUIRED");
  const auth = await signedIn();
  await act(() => auth.current.removeMethod("google-id"));
  await act(() => auth.current.reauthenticateByEmail());
  act(() => auth.current.cancelReauthentication());
  expect(localStorage.getItem(PENDING_ACTION_KEY)).toBeNull();
});

test("after a new sign-in the action comes back and is not executed", async () => {
  savePendingAction("user-1", removal, Date.now());
  signedInAt = new Date().toISOString();
  const auth = await signedIn();
  expect(auth.current.resumedAction).toEqual(removal);
  expect(sent).toEqual([]);
  act(() => auth.current.clearResumedAction());
  expect(auth.current.resumedAction).toBeNull();
});

test("the link of the e-mail brings the action back", async () => {
  savePendingAction("user-1", removal, Date.now());
  window.history.replaceState(null, "", "/auth/confirm#token=abc");
  const auth = await signedIn();
  expect(auth.current.resumedAction).toBeNull();
  await act(async () => auth.current.confirmEmail());
  await waitFor(() => expect(auth.current.resumedAction).toEqual(removal));
  expect(sent.map(({ method }) => method)).toEqual(["POST"]);
});

test("a link still to be confirmed keeps the action waiting", async () => {
  savePendingAction("user-1", removal, Date.now());
  signedInAt = new Date().toISOString();
  window.history.replaceState(null, "", "/auth/confirm#token=abc");
  const auth = await signedIn();
  expect(auth.current.resumedAction).toBeNull();
  await act(async () => auth.current.confirmEmail());
  await waitFor(() => expect(auth.current.resumedAction).toEqual(removal));
});

test("reloading without a new sign-in leaves the action waiting", async () => {
  savePendingAction("user-1", removal, Date.now());
  const auth = await signedIn();
  expect(auth.current.resumedAction).toBeNull();
  expect(localStorage.getItem(PENDING_ACTION_KEY)).not.toBeNull();
});

test("signing in as another user discards the action", async () => {
  savePendingAction("user-1", removal, Date.now());
  userId = "user-2";
  signedInAt = new Date().toISOString();
  const auth = await signedIn();
  expect(auth.current.resumedAction).toBeNull();
  expect(localStorage.getItem(PENDING_ACTION_KEY)).toBeNull();
});
