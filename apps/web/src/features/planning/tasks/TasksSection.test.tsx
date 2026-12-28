// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installDialog } from "../../../test/dialog";
import { AuthError } from "../../../shared/api/http";
import * as occurrences from "./occurrences-api";
import { TaskSelectionContext } from "./task-selection";
import { TasksSection } from "./TasksSection";
import type { OccurrenceStatus, Task } from "./tasks-api";

vi.mock("./occurrences-api");

const instant = "2026-12-26T12:00:00.000Z";
const task = (id: string, status: OccurrenceStatus): Task => ({
  id,
  actionPlanId: "plan",
  title: `Tarefa ${id}`,
  notes: `Notas de ${id}`,
  dueDate: null,
  priority: null,
  estimateMinutes: 90,
  archivedAt: null,
  checklist: [],
  recurrence: null,
  occurrence: {
    id: `occurrence-${id}`,
    status,
    plannedDate: null,
    dueDate: null,
    completedAt: status === "DONE" ? instant : null,
    version: 1,
    checklist: [],
  },
  createdAt: instant,
  updatedAt: instant,
  version: 1,
});

let tasks: Task[];
let futureSessions: number;
const onNotice = vi.fn();
const onSessionEnded = vi.fn();

beforeEach(() => {
  installDialog();
  vi.resetAllMocks();
  tasks = [task("a", "TODO"), task("b", "IN_PROGRESS")];
  futureSessions = 0;
  vi.mocked(occurrences.listOccurrences).mockImplementation(async () => ({
    items: tasks,
    nextCursor: null,
  }));
  vi.mocked(occurrences.getOccurrence).mockImplementation(async (item) => ({
    ...(tasks.find(({ id }) => id === item.id) ?? item),
    futureSessions,
  }));
  vi.mocked(occurrences.updateOccurrence).mockImplementation(
    async (item, { status }) => {
      tasks = tasks.map((other) =>
        other.id === item.id ? task(item.id, status) : other,
      );
      return task(item.id, status);
    },
  );
});
afterEach(cleanup);

// The workspace owns the open task and the place where its panel is drawn.
function Host({ readOnlyReason }: { readOnlyReason?: string }) {
  const [taskId, select] = useState<string | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <TaskSelectionContext value={{ taskId, select, slot }}>
      <TasksSection
        actionPlanId="plan"
        planTitle="Plano"
        timezone="UTC"
        readOnlyReason={readOnlyReason}
        emptyMessage="Nada por aqui."
        onSessionEnded={onSessionEnded}
        onNotice={onNotice}
      />
      <div ref={setSlot} />
    </TaskSelectionContext>
  );
}

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name });
async function press(name: string) {
  await waitFor(() => expect(button(name).disabled).toBe(false));
  fireEvent.click(button(name));
}
const panel = () => screen.getByRole("complementary");
async function openTask(id: string) {
  await screen.findByText(`Tarefa ${id}`);
  await press(`Ver tarefa Tarefa ${id}`);
  await screen.findByRole("heading", { name: `Tarefa ${id}` });
}

test("the row control completes a task and announces 'Tarefa concluída.'", async () => {
  render(<Host />);
  await screen.findByText("Tarefa a");
  await press("Concluir Tarefa a");
  await waitFor(() =>
    expect(onNotice).toHaveBeenLastCalledWith("Tarefa concluída."),
  );
  expect(vi.mocked(occurrences.updateOccurrence).mock.calls[0]?.[1]).toEqual({
    status: "DONE",
    expectedFutureSessions: 0,
  });
  await waitFor(() =>
    expect(document.activeElement).toBe(button("Reabrir Tarefa a")),
  );
});

test("completing with reserved sessions asks before saving", async () => {
  futureSessions = 2;
  render(<Host />);
  await screen.findByText("Tarefa a");
  await press("Concluir Tarefa a");
  const dialog = await screen.findByRole("dialog");
  expect(dialog.textContent).toContain("2 sessão(ões)");
  expect(occurrences.updateOccurrence).not.toHaveBeenCalled();
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Concluir tarefa" }),
  );
  await waitFor(() =>
    expect(occurrences.updateOccurrence).toHaveBeenCalledWith(
      expect.objectContaining({ id: "a" }),
      { status: "DONE", expectedFutureSessions: 2 },
    ),
  );
});

test.each(["DONE", "CANCELLED"] as const)(
  "the control on a %s task reopens it as TODO",
  async (status) => {
    tasks = [task("a", status)];
    render(<Host />);
    await screen.findByText("Tarefa a");
    await press("Reabrir Tarefa a");
    await waitFor(() =>
      expect(
        vi.mocked(occurrences.updateOccurrence).mock.calls[0]?.[1],
      ).toEqual({ status: "TODO" }),
    );
  },
);

test("an in-progress task offers 'Marcar como pendente'", async () => {
  render(<Host />);
  await openTask("b");
  await press("Marcar como pendente");
  await waitFor(() =>
    expect(onNotice).toHaveBeenLastCalledWith("Tarefa marcada como pendente."),
  );
  // The panel stays open with the confirmed state.
  await within(panel()).findByRole("button", { name: "Iniciar" });
});

test("opening another task replaces the panel content", async () => {
  render(<Host />);
  await openTask("a");
  expect(panel().textContent).toContain("Notas de a");
  expect(panel().textContent).toContain("1 h 30 min");
  await openTask("b");
  expect(screen.getAllByRole("complementary")).toHaveLength(1);
  expect(panel().textContent).not.toContain("Notas de a");
});

test("Escape closes the panel and returns focus to the row", async () => {
  render(<Host />);
  await openTask("a");
  await waitFor(() =>
    expect(document.activeElement?.textContent).toBe("Tarefa a"),
  );
  fireEvent.keyDown(panel(), { key: "Escape" });
  expect(screen.queryByRole("complementary")).toBeNull();
  await waitFor(() =>
    expect(document.activeElement).toBe(button("Ver tarefa Tarefa a")),
  );
});

test("an archived plan shows the control disabled and no actions", async () => {
  render(<Host readOnlyReason="Este plano está arquivado." />);
  await screen.findByText("Tarefa a");
  expect(button("Concluir Tarefa a").disabled).toBe(true);
  expect(
    screen.queryByRole("button", { name: "Opções de Tarefa a" }),
  ).toBeNull();
  await openTask("a");
  const names = within(panel())
    .getAllByRole("button")
    .map((item) => item.getAttribute("aria-label") ?? item.textContent);
  expect(names).toEqual(["Fechar detalhe"]);
});

test("the list stays visible while a change is reloaded", async () => {
  render(<Host />);
  await screen.findByText("Tarefa a");
  let release: () => void = () => {};
  vi.mocked(occurrences.listOccurrences).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = () => resolve({ items: tasks, nextCursor: null });
      }),
  );
  await press("Concluir Tarefa a");
  await waitFor(() =>
    expect(occurrences.listOccurrences).toHaveBeenCalledTimes(2),
  );
  expect(screen.getByText("Tarefa a")).toBeTruthy();
  release();
  await screen.findByRole("button", { name: "Reabrir Tarefa a" });
});

test("a task without priority shows the neutral marker beside its label", async () => {
  render(<Host />);
  await openTask("a");
  const label = within(panel()).getByText("Sem prioridade");
  const marker = label.querySelector(".cherry-priority-dot");
  expect(marker?.getAttribute("data-priority")).toBe("");
  expect(marker?.getAttribute("aria-hidden")).toBe("true");
});

test("'Atualizar revisão' appears only after a 409 and refreshes the session count", async () => {
  futureSessions = 1;
  vi.mocked(occurrences.updateOccurrence).mockRejectedValueOnce(
    new AuthError(409),
  );
  render(<Host />);
  await screen.findByText("Tarefa a");
  await press("Concluir Tarefa a");
  await screen.findByRole("dialog");
  expect(
    screen.queryByRole("button", { name: "Atualizar revisão" }),
  ).toBeNull();
  futureSessions = 3;
  await press("Concluir tarefa");
  fireEvent.click(
    await screen.findByRole("button", { name: "Atualizar revisão" }),
  );
  await screen.findByText(/3 sessão\(ões\)/);
  expect(occurrences.updateOccurrence).toHaveBeenCalledTimes(1);
  await press("Concluir tarefa");
  await waitFor(() =>
    expect(occurrences.updateOccurrence).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: "a" }),
      { status: "DONE", expectedFutureSessions: 3 },
    ),
  );
});
