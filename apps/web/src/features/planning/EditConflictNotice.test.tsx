// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installDialog } from "../../test/dialog";
import { ActionPlanForm } from "./action-plans/ActionPlanForm";
import type { ActionPlanDetail } from "./action-plans/action-plans-api";

const instant = "2026-12-20T15:00:00.000Z";
const plan: ActionPlanDetail = {
  id: "plan",
  projectId: "project",
  title: "Estudar",
  description: null,
  startDate: null,
  dueDate: null,
  status: "ACTIVE",
  position: 0,
  version: 1,
  createdAt: instant,
  updatedAt: instant,
  futureSessions: 0,
};
const newer = { ...plan, dueDate: "2027-03", version: 2 };
const newest = { ...newer, description: "Com o grupo", version: 3 };
const onSave = vi.fn();
const onUseLatest = vi.fn();
const onCancel = vi.fn();

beforeEach(() => {
  installDialog();
  vi.resetAllMocks();
  render(
    <ActionPlanForm
      plan={plan}
      timezone="UTC"
      pending={false}
      error=""
      onSave={onSave}
      onUseLatest={onUseLatest}
      onCancel={onCancel}
    />,
  );
});
afterEach(cleanup);

const button = (name: string) => screen.getByRole("button", { name });
const rename = (value: string) =>
  fireEvent.change(screen.getByLabelText("Nome (obrigatório)"), {
    target: { value },
  });
const heading = "Este plano mudou enquanto você editava";

test("'Salvar minhas alterações' sends the latest version", async () => {
  onSave.mockResolvedValueOnce({ kind: "conflict", latest: newer });
  rename("Praticar");
  fireEvent.click(button("Salvar plano"));
  const title = await screen.findByText(heading);
  expect(document.activeElement).toBe(title);
  expect(screen.getByRole("group", { name: heading }).textContent).toContain(
    "Término previsto",
  );
  onSave.mockResolvedValueOnce({ kind: "saved" });
  fireEvent.click(button("Salvar minhas alterações"));
  expect(onSave).toHaveBeenLastCalledWith(
    {
      title: "Praticar",
      description: null,
      status: "ACTIVE",
      startDate: null,
      dueDate: "2027-03",
    },
    newer,
  );
});

test("a field changed on both sides shows the two values", async () => {
  onSave.mockResolvedValueOnce({
    kind: "conflict",
    latest: { ...newer, title: "Ler" },
  });
  rename("Praticar");
  fireEvent.click(button("Salvar plano"));
  await screen.findByText(heading);
  expect(screen.getByText("Praticar")).toBeTruthy();
  expect(screen.getByText("Ler")).toBeTruthy();
});

test("without changes of mine, only 'Usar a versão atual' is offered", async () => {
  onSave.mockResolvedValueOnce({ kind: "conflict", latest: newer });
  fireEvent.click(button("Salvar plano"));
  await screen.findByText(heading);
  expect(
    screen.queryByRole("button", { name: "Salvar minhas alterações" }),
  ).toBeNull();
  fireEvent.click(button("Usar a versão atual"));
  expect(onUseLatest).toHaveBeenCalledExactlyOnceWith(newer);
});

test("a second 409 shows the newer version instead of looping", async () => {
  onSave.mockResolvedValueOnce({ kind: "conflict", latest: newer });
  rename("Praticar");
  fireEvent.click(button("Salvar plano"));
  await screen.findByText(heading);
  onSave.mockResolvedValueOnce({ kind: "conflict", latest: newest });
  fireEvent.click(button("Salvar minhas alterações"));
  await screen.findByText("Com o grupo");
  expect(onSave).toHaveBeenCalledTimes(2);
  onSave.mockResolvedValueOnce({ kind: "saved" });
  fireEvent.click(button("Salvar minhas alterações"));
  expect(onSave).toHaveBeenLastCalledWith(
    expect.objectContaining({
      title: "Praticar",
      description: "Com o grupo",
      dueDate: "2027-03",
    }),
    newest,
  );
});

test("a record deleted elsewhere says it no longer exists and offers only 'Fechar'", async () => {
  onSave.mockResolvedValueOnce({ kind: "gone" });
  rename("Praticar");
  fireEvent.click(button("Salvar plano"));
  await screen.findByText("Este plano não existe mais");
  for (const name of ["Salvar plano", "Salvar minhas alterações", "Cancelar"])
    expect(screen.queryByRole("button", { name })).toBeNull();
  fireEvent.click(button("Fechar"));
  expect(onCancel).toHaveBeenCalledTimes(1);
});
