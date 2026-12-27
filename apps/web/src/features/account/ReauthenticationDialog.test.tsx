// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { installDialog } from "../../test/dialog";
import { AccountMethods } from "./AccountMethods";
import { ConnectedDevices } from "./ConnectedDevices";
import { ReauthenticationDialog } from "./ReauthenticationDialog";

beforeAll(installDialog);
afterEach(cleanup);

const google = { id: "google-id", provider: "google" };
const email = { id: "email-id", provider: "email" };
const session = {
  id: "current",
  isCurrent: true,
  createdAt: "2026-12-20T10:00:00.000Z",
  expiresAt: "2027-01-20T10:00:00.000Z",
  browser: "Chrome",
  operatingSystem: "Windows",
  device: "desktop" as const,
  location: null,
  localEnvironment: false,
};

function dialogProps(
  props: Partial<Parameters<typeof ReauthenticationDialog>[0]> = {},
) {
  return {
    email: "ana@example.invalid",
    methods: [google, email],
    isGoogleEnabled: true,
    pendingAction: null,
    sent: false,
    secondsUntilResend: 0,
    error: "",
    onGoogle: vi.fn(),
    onEmail: vi.fn(),
    onCancel: vi.fn(),
    ...props,
  };
}

function renderMethods(
  props: Partial<Parameters<typeof AccountMethods>[0]> = {},
) {
  const onRemove = vi.fn(async () => undefined);
  render(
    <AccountMethods
      email="ana@example.invalid"
      methods={[google, email]}
      isGoogleEnabled
      isBusy={false}
      pendingAction={null}
      secondsUntilResend={0}
      resumed={null}
      onResumed={vi.fn()}
      onRemove={onRemove}
      onLinkGoogle={vi.fn()}
      onLinkEmail={vi.fn()}
      {...props}
    />,
  );
  return onRemove;
}

test("offers the methods of the account", () => {
  const props = dialogProps();
  render(<ReauthenticationDialog {...props} />);
  screen.getByRole("dialog", { name: "Entre novamente para continuar" });
  fireEvent.click(screen.getByRole("button", { name: "Entrar com Google" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Receber link de entrada" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(props.onGoogle).toHaveBeenCalledTimes(1);
  expect(props.onEmail).toHaveBeenCalledTimes(1);
  expect(props.onCancel).toHaveBeenCalledTimes(1);
});

test("e-mail is offered only when the account has that method", () => {
  render(<ReauthenticationDialog {...dialogProps({ methods: [google] })} />);
  expect(
    screen.queryByRole("button", { name: "Receber link de entrada" }),
  ).toBeNull();
  cleanup();
  render(<ReauthenticationDialog {...dialogProps({ methods: [email] })} />);
  expect(
    screen.queryByRole("button", { name: "Entrar com Google" }),
  ).toBeNull();
});

test("announces the link and respects the interval between e-mails", () => {
  render(
    <ReauthenticationDialog
      {...dialogProps({ sent: true, secondsUntilResend: 30 })}
    />,
  );
  expect(screen.getByRole("status").textContent).toContain(
    "ana@example.invalid",
  );
  expect(
    screen.getByRole<HTMLButtonElement>("button", { name: "Reenviar em 0:30" })
      .disabled,
  ).toBe(true);
});

test("removing a method sends nothing before confirmation", () => {
  const onRemove = renderMethods();
  fireEvent.click(screen.getByRole("button", { name: "Remover Google" }));
  screen.getByRole("dialog", { name: "Remover a entrada por Google?" });
  expect(onRemove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Remover método" }));
  expect(onRemove).toHaveBeenCalledWith("google-id");
});

test("a resumed removal opens the same confirmation, not yet executed", () => {
  const onResumed = vi.fn();
  const onRemove = renderMethods({
    resumed: { kind: "remove-method", targetId: "email-id" },
    onResumed,
  });
  screen.getByRole("dialog", { name: "Remover a entrada por e-mail?" });
  expect(onRemove).not.toHaveBeenCalled();
  expect(onResumed).toHaveBeenCalled();
});

test("a resumed link returns the focus to its button", () => {
  renderMethods({ methods: [email], resumed: { kind: "link-google" } });
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Vincular Google" }),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("a resumed action whose target is gone opens nothing", () => {
  renderMethods({ resumed: { kind: "remove-method", targetId: "gone" } });
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("revoking a session sends nothing before confirmation", () => {
  const onRevoke = vi.fn(async () => undefined);
  render(
    <ConnectedDevices
      sessions={[session, { ...session, id: "other", isCurrent: false }]}
      isBusy={false}
      pendingAction={null}
      resumed={null}
      onResumed={vi.fn()}
      onRevoke={onRevoke}
      onRefresh={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Revogar esta sessão" }));
  expect(screen.getByRole("dialog").textContent).toContain(
    "Você sai do Cherry agora e precisa entrar novamente.",
  );
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(onRevoke).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", {
      name: "Revogar o acesso de Chrome · Windows · Computador",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Revogar sessão" }));
  expect(onRevoke).toHaveBeenCalledWith("other", false);
});
