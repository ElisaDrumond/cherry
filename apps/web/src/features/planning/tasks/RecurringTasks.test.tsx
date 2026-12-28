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
import { civilToday } from "../projects/civil-calendar";
import * as occurrences from "./occurrences-api";
import { deviceTimezone, isoWeekday } from "./recurrence";
import { TaskSelectionContext } from "./task-selection";
import * as tasksApi from "./tasks-api";
import type { OccurrenceStatus, Task } from "./tasks-api";
import { TasksSection } from "./TasksSection";

vi.mock("./occurrences-api");
vi.mock("./tasks-api", async (original) => ({
  ...(await original<typeof tasksApi>()),
  createTask: vi.fn(),
  getTask: vi.fn(),
  updateTask: vi.fn(),
}));

const instant = "2026-12-26T12:00:00.000Z";
const DAYS = ["2027-01-04", "2027-01-11", "2027-01-18"];
let states: OccurrenceStatus[];
const date = (index: number): Task => ({
  id: "series",
  actionPlanId: "plan",
  title: "Estudar",
  notes: null,
  dueDate: null,
  priority: null,
  estimateMinutes: null,
  archivedAt: null,
  checklist: [{ id: "item", label: "Ler", position: 0 }],
  recurrence: {
    frequency: "WEEKLY",
    interval: 1,
    weekdays: [1],
    monthDay: null,
    startDate: DAYS[0] ?? "",
    endDate: null,
    timezone: "America/Sao_Paulo",
  },
  occurrence: {
    id: `date-${index}`,
    status: states[index] ?? "TODO",
    plannedDate: DAYS[index] ?? null,
    dueDate: DAYS[index] ?? null,
    completedAt: null,
    version: 1,
    checklist: [{ id: "item", isDone: index === 0 }],
  },
  createdAt: instant,
  updatedAt: instant,
  version: 1,
});
const near = (index: number) =>
  DAYS[index] ? { id: `date-${index}`, plannedDate: DAYS[index] } : null;
const indexOf = (task: Task) => Number(task.occurrence?.id.slice(5));
const onNotice = vi.fn();

beforeEach(() => {
  installDialog();
  vi.resetAllMocks();
  states = ["TODO", "TODO", "TODO"];
  // Like the API: the oldest open date, or every date of finished work.
  vi.mocked(occurrences.listOccurrences).mockImplementation(
    async (_, __, status) => ({
      items:
        status === "DONE"
          ? [2, 1, 0].filter((index) => states[index] === "DONE").map(date)
          : [date(states.indexOf("TODO"))],
      nextCursor: null,
    }),
  );
  vi.mocked(occurrences.getOccurrence).mockImplementation(async (task) => {
    const index = indexOf(task);
    return {
      ...date(index),
      futureSessions: 0,
      previous: near(index - 1),
      next: near(index + 1),
    };
  });
  vi.mocked(occurrences.updateOccurrence).mockImplementation(
    async (task, { status }) => {
      states[indexOf(task)] = status;
      return date(indexOf(task));
    },
  );
});
afterEach(cleanup);

function Host() {
  const [taskId, select] = useState<string | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <TaskSelectionContext value={{ taskId, select, slot }}>
      <TasksSection
        actionPlanId="plan"
        planTitle="Plano"
        timezone="UTC"
        emptyMessage="Nada por aqui."
        onSessionEnded={vi.fn()}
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
const field = (label: string | RegExp) =>
  screen.getByLabelText<HTMLInputElement>(label);
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(field(label), { target: { value } });

test("completing a date moves the row to the next one and keeps the focus", async () => {
  render(<Host />);
  await screen.findByText("Toda semana: seg");
  await press("Concluir Estudar, 4 jan 2027");
  await screen.findByRole("button", { name: "Concluir Estudar, 11 jan 2027" });
  expect(onNotice).toHaveBeenLastCalledWith("Tarefa de 4 jan 2027 concluída.");
  await waitFor(() =>
    expect(document.activeElement).toBe(
      button("Concluir Estudar, 11 jan 2027"),
    ),
  );
});

test("the panel opens any date, with its own checklist and state", async () => {
  render(<Host />);
  await screen.findByText("Estudar");
  await press("Ver tarefa Estudar, 4 jan 2027");
  await screen.findByRole("complementary");
  expect(panel().textContent).toContain("America/Sao_Paulo");
  expect(button("Data anterior").disabled).toBe(true);
  const box = () => within(panel()).getByRole<HTMLInputElement>("checkbox");
  expect(box().checked).toBe(true);
  await press("Próxima data: 11 jan 2027");
  await screen.findByRole("button", { name: "Próxima data: 18 jan 2027" });
  expect(box().checked).toBe(false);

  // Only the date on screen changes; the older one stays in the list.
  await press("Concluir");
  await waitFor(() => expect(states).toEqual(["TODO", "DONE", "TODO"]));
  await within(panel()).findByText("Concluída");
  expect(button("Concluir Estudar, 4 jan 2027")).toBeTruthy();

  // Completing the row does not replace the date open in the panel.
  await press("Concluir Estudar, 4 jan 2027");
  await waitFor(() => expect(states[0]).toBe("DONE"));
  await waitFor(() =>
    expect(button("Data anterior: 4 jan 2027").disabled).toBe(false),
  );
});

test("the completed filter lists each date as its own row", async () => {
  states = ["DONE", "DONE", "TODO"];
  render(<Host />);
  await screen.findByText("Estudar");
  fireEvent.change(field("Estado"), { target: { value: "DONE" } });
  await screen.findByRole("button", { name: "Reabrir Estudar, 4 jan 2027" });
  await press("Ver tarefa Estudar, 4 jan 2027");
  await screen.findByRole("complementary");
  expect(document.querySelectorAll("[data-selected]")).toHaveLength(1);
  const ids = [...document.querySelectorAll("[id]")].map(({ id }) => id);
  expect(new Set(ids).size).toBe(ids.length);
});

test("cancelling says that only one date is affected", async () => {
  render(<Host />);
  await screen.findByText("Estudar");
  await press("Ver tarefa Estudar, 4 jan 2027");
  await press("Cancelar esta data");
  const dialog = await screen.findByRole("dialog");
  expect(dialog.textContent).toContain("as outras continuam");
});

async function openForm() {
  render(<Host />);
  await screen.findByText("Estudar");
  await press("Nova tarefa");
  await press("Mais detalhes");
  await screen.findByRole("dialog");
  type("Nome (obrigatório)", "Revisar");
}

test("the form creates a rule in the time zone of the device", async () => {
  vi.mocked(tasksApi.createTask).mockResolvedValue(date(0));
  await openForm();
  expect(screen.getByLabelText(/^Prazo/)).toBeTruthy();
  fireEvent.click(field("Semanal"));
  expect(screen.queryByLabelText(/^Prazo/)).toBeNull();
  const timezone = deviceTimezone("UTC");
  const today = civilToday(timezone);
  const chosen = isoWeekday(today);
  const other = chosen === 1 ? "Terça" : "Segunda";
  fireEvent.click(field(other));
  type(/^Repetir a cada/, "2");
  await press("Salvar tarefa");
  await waitFor(() => expect(tasksApi.createTask).toHaveBeenCalled());
  const sent = vi.mocked(tasksApi.createTask).mock.calls[0]?.[1];
  expect(sent?.dueDate).toBeNull();
  expect(sent?.recurrence).toEqual({
    frequency: "WEEKLY",
    interval: 2,
    weekdays: [chosen, chosen === 1 ? 2 : 1].sort((a, b) => a - b),
    startDate: today,
    endDate: null,
    timezone,
  });
});

test("the form explains skipped months and blocks an incomplete rule", async () => {
  await openForm();
  fireEvent.click(field("Mensal"));
  type("Dia do mês", "31");
  expect(screen.getByText("Meses sem o dia 31 são pulados.")).toBeTruthy();
  type("Dia do mês", "28");
  expect(screen.queryByText(/são pulados/)).toBeNull();
  type("Dia do mês", "");
  expect(button("Salvar tarefa").disabled).toBe(true);
  fireEvent.click(field("Semanal"));
  fireEvent.click(screen.getByRole("checkbox", { checked: true }));
  expect(screen.getByText(/Escolha pelo menos um dia/)).toBeTruthy();
  expect(button("Salvar tarefa").disabled).toBe(true);
});

test("editing a series shows its rule without a due date or rule fields", async () => {
  vi.mocked(tasksApi.updateTask).mockResolvedValue(date(0));
  render(<Host />);
  await screen.findByText("Estudar");
  await press("Ver tarefa Estudar, 4 jan 2027");
  await press("Editar tarefa");
  const dialog = await screen.findByRole("dialog");
  expect(dialog.textContent).toContain("Toda semana: seg.");
  expect(within(dialog).queryByLabelText(/^Prazo/)).toBeNull();
  expect(within(dialog).queryByRole("radio", { name: "Diária" })).toBeNull();
  type("Nome (obrigatório)", "Estudar mais");
  await press("Salvar tarefa");
  await waitFor(() => expect(tasksApi.updateTask).toHaveBeenCalled());
  expect(vi.mocked(tasksApi.updateTask).mock.calls[0]?.[1]).not.toHaveProperty(
    "recurrence",
  );
  // The panel keeps the date that was open.
  await waitFor(() =>
    expect(button("Próxima data: 11 jan 2027").disabled).toBe(false),
  );
});
