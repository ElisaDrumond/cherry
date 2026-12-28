// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installDialog } from "../../../test/dialog";
import * as occurrences from "./occurrences-api";
import { TaskDraftsContext, useDraftStore } from "./task-drafts";
import * as tasksApi from "./tasks-api";
import type { Task, TaskFields } from "./tasks-api";
import { TasksSection } from "./TasksSection";

vi.mock("./occurrences-api", () => ({
  listOccurrences: vi.fn(),
  getOccurrence: vi.fn(),
  updateOccurrence: vi.fn(),
  markChecklistItem: vi.fn(),
}));
vi.mock("./tasks-api", async (original) => ({
  ...(await original<typeof tasksApi>()),
  createTask: vi.fn(),
}));

const instant = "2026-12-20T15:00:00.000Z";
const created = (fields: TaskFields): Task => ({
  id: fields.title,
  actionPlanId: null,
  title: fields.title,
  notes: fields.notes,
  dueDate: null,
  priority: null,
  estimateMinutes: null,
  archivedAt: null,
  checklist: [],
  recurrence: null,
  occurrence: {
    id: `occurrence-${fields.title}`,
    status: "TODO",
    plannedDate: null,
    dueDate: null,
    completedAt: null,
    version: 1,
    checklist: [],
  },
  createdAt: instant,
  updatedAt: instant,
  version: 1,
});

let tasks: Task[];
const onNotice = vi.fn();
const onSessionEnded = vi.fn();
beforeEach(() => {
  installDialog();
  vi.resetAllMocks();
  tasks = [];
  vi.mocked(occurrences.listOccurrences).mockImplementation(async () => ({
    items: tasks,
    nextCursor: null,
  }));
  vi.mocked(tasksApi.createTask).mockImplementation(async (_, fields) => {
    const task = created(fields);
    tasks = [...tasks, task];
    return task;
  });
});
afterEach(cleanup);

function Host({ plan }: { plan: string | null }) {
  const drafts = useDraftStore();
  return (
    <TaskDraftsContext value={drafts}>
      <TasksSection
        key={plan}
        actionPlanId={plan}
        planTitle="Plano"
        timezone="UTC"
        emptyMessage="Nada por aqui."
        onSessionEnded={onSessionEnded}
        onNotice={onNotice}
      />
    </TaskDraftsContext>
  );
}

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name });
const field = () =>
  screen.getByRole<HTMLInputElement>("textbox", { name: "Nome da tarefa" });
const type = (value: string) =>
  fireEvent.change(field(), { target: { value } });
async function press(name: string) {
  await waitFor(() => expect(button(name).disabled).toBe(false));
  fireEvent.click(button(name));
}

test("the button toggles the field and reads 'Continuar rascunho' while text is kept", async () => {
  render(<Host plan={null} />);
  await press("Nova tarefa");
  expect(button("Nova tarefa").getAttribute("aria-expanded")).toBe("true");
  expect(document.activeElement).toBe(field());
  type("Comprar pão");
  await press("Nova tarefa");
  expect(screen.queryByRole("textbox")).toBeNull();
  await press("Continuar rascunho");
  expect(field().value).toBe("Comprar pão");
});

test("closing with text announces that the draft is kept", async () => {
  render(<Host plan={null} />);
  await press("Nova tarefa");
  fireEvent.keyDown(field(), { key: "Escape" });
  expect(onNotice).not.toHaveBeenCalled();
  await press("Nova tarefa");
  type("Comprar pão");
  fireEvent.keyDown(field(), { key: "Escape" });
  expect(onNotice).toHaveBeenLastCalledWith(
    "Rascunho guardado. Abra Nova tarefa para continuar.",
  );
  expect(document.activeElement).toBe(button("Continuar rascunho"));
});

test("'Descartar rascunho' clears the text; without text the button reads 'Cancelar'", async () => {
  render(<Host plan={null} />);
  await press("Nova tarefa");
  expect(button("Cancelar")).toBeTruthy();
  type("Comprar pão");
  await press("Descartar rascunho");
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(onNotice).not.toHaveBeenCalled();
  await press("Nova tarefa");
  expect(field().value).toBe("");
});

test("drafts of two plans never mix", async () => {
  const { rerender } = render(<Host plan="a" />);
  await press("Nova tarefa");
  type("Só do plano a");
  rerender(<Host plan="b" />);
  await press("Nova tarefa");
  expect(field().value).toBe("");
  type("Só do plano b");
  rerender(<Host plan="a" />);
  await press("Continuar rascunho");
  expect(field().value).toBe("Só do plano a");
});

test("adding clears the field, keeps it open and focused", async () => {
  render(<Host plan="a" />);
  await press("Nova tarefa");
  type("   ");
  await press("Adicionar");
  expect(tasksApi.createTask).not.toHaveBeenCalled();
  type("  Comprar pão ");
  expect(field().maxLength).toBe(120);
  await press("Adicionar");
  await screen.findByRole("button", { name: "Ver tarefa Comprar pão" });
  expect(tasksApi.createTask).toHaveBeenCalledExactlyOnceWith("a", {
    title: "Comprar pão",
    notes: null,
    dueDate: null,
    priority: null,
    estimateMinutes: null,
    checklist: [],
  });
  expect(field().value).toBe("");
  expect(document.activeElement).toBe(field());
});

test("a task added while a filter hides it brings the open list back", async () => {
  render(<Host plan={null} />);
  await press("Nova tarefa");
  fireEvent.change(screen.getByLabelText("Mostrar tarefas"), {
    target: { value: "archived" },
  });
  type("Comprar pão");
  await press("Adicionar");
  await waitFor(() =>
    expect(
      screen.getByLabelText<HTMLSelectElement>("Mostrar tarefas").value,
    ).toBe("active"),
  );
});

test("a failed creation keeps the text and asks to check the list first", async () => {
  vi.mocked(tasksApi.createTask).mockRejectedValueOnce(new Error("offline"));
  render(<Host plan={null} />);
  await press("Nova tarefa");
  type("Comprar pão");
  await press("Adicionar");
  const alert = await screen.findByText(/confira a lista antes/i);
  expect(alert.getAttribute("role")).toBe("alert");
  expect(field().value).toBe("Comprar pão");
  expect(tasksApi.createTask).toHaveBeenCalledTimes(1);
  await waitFor(() =>
    expect(occurrences.listOccurrences).toHaveBeenCalledTimes(2),
  );
  type("Comprar pães");
  expect(screen.queryByText(/confira a lista antes/i)).toBeNull();
});

test("'Mais detalhes' opens the full form with the title filled in", async () => {
  render(<Host plan={null} />);
  await press("Nova tarefa");
  type("Comprar pão");
  await press("Mais detalhes");
  let form = within(await screen.findByRole("dialog"));
  const name = form.getByLabelText<HTMLInputElement>("Nome (obrigatório)");
  expect(name.value).toBe("Comprar pão");
  // Cancelling the full form keeps the original draft.
  fireEvent.change(name, { target: { value: "Outro nome" } });
  fireEvent.click(form.getByRole("button", { name: "Cancelar" }));
  fireEvent.click(form.getByRole("button", { name: "Descartar" }));
  expect(field().value).toBe("Comprar pão");
  await waitFor(() =>
    expect(document.activeElement).toBe(button("Mais detalhes")),
  );
  // Saving it uses the draft up.
  await press("Mais detalhes");
  form = within(await screen.findByRole("dialog"));
  fireEvent.click(form.getByRole("button", { name: "Salvar tarefa" }));
  await screen.findByRole("button", { name: "Ver tarefa Comprar pão" });
  expect(screen.queryByRole("textbox")).toBeNull();
  await waitFor(() =>
    expect(document.activeElement).toBe(button("Nova tarefa")),
  );
});
