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
import type { ProjectDetail } from "../projects/projects-api";
import { ActionPlansSection } from "./ActionPlansSection";

const instant = "2026-12-18T00:00:00.000Z";
const project: ProjectDetail = {
  id: "project",
  title: "Projeto",
  areaId: null,
  area: null,
  objective: null,
  description: null,
  color: null,
  effectiveColor: null,
  priority: null,
  startDate: null,
  dueDate: null,
  status: "ACTIVE",
  createdAt: instant,
  updatedAt: instant,
  version: 1,
  futureSessions: 0,
  linkedPlans: 2,
};
const plan = (id: string, position: number) => ({
  id,
  projectId: "project",
  title: `Plano ${id}`,
  description: null,
  startDate: null,
  dueDate: null,
  status: "ACTIVE",
  position,
  createdAt: instant,
  updatedAt: instant,
  version: 1,
});
const occurrence = (planId: string) => ({
  id: `occurrence-${planId}`,
  status: "TODO",
  plannedDate: null,
  dueDate: null,
  completedAt: null,
  version: 1,
  checklist: [],
  task: {
    id: `task-${planId}`,
    actionPlanId: planId,
    title: `Tarefa de ${planId}`,
    notes: null,
    dueDate: null,
    priority: null,
    estimateMinutes: null,
    archivedAt: null,
    recurrence: null,
    checklist: [],
    createdAt: instant,
    updatedAt: instant,
    version: 1,
  },
});

let plans: ReturnType<typeof plan>[];
let emptyPlans: string[];
let nextTasks: string | null;
let fetchMock: ReturnType<typeof vi.fn>;
const occurrenceCalls = () =>
  fetchMock.mock.calls.filter(([url]) => String(url).includes("/occurrences?"))
    .length;

beforeEach(() => {
  installDialog();
  plans = [plan("a", 0), plan("b", 1)];
  emptyPlans = [];
  nextTasks = null;
  fetchMock = vi.fn(async (input: string) => {
    const url = new URL(input, "http://cherry.invalid");
    const planId = url.searchParams.get("actionPlanId") ?? "";
    if (url.pathname.endsWith("/occurrences"))
      return Response.json({
        items: emptyPlans.includes(planId) ? [] : [occurrence(planId)],
        nextCursor: nextTasks,
      });
    if (url.pathname.endsWith("/plans/order"))
      return Response.json({ reordered: true });
    if (url.pathname.endsWith("/plans"))
      return Response.json({ items: plans, nextCursor: null });
    return Response.json({
      ...plans.find(({ id }) => url.pathname.endsWith(`/plans/${id}`)),
      futureSessions: 0,
    });
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const setOpenPlan = vi.fn();
const noop = () => {};
const refreshProject = () => Promise.resolve(project);

async function renderPlans() {
  render(
    <ActionPlansSection
      project={project}
      timezone="UTC"
      busy={false}
      onSessionEnded={noop}
      onNotice={noop}
      refreshProject={refreshProject}
      onProjectStale={noop}
      openPlan={null}
      setOpenPlan={setOpenPlan}
      actionsSlot={null}
    />,
  );
  await waitFor(() =>
    expect(screen.queryByText("Carregando planos…")).toBeNull(),
  );
}
const toggle = (name: string) =>
  screen.getByRole("button", { name: `${name} Plano a` });

test("a plan loads its tasks only when first expanded", async () => {
  await renderPlans();
  expect(occurrenceCalls()).toBe(0);
  expect(toggle("Expandir").getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(toggle("Expandir"));
  await screen.findByText("Tarefa de a");
  expect(occurrenceCalls()).toBe(1);
  fireEvent.click(toggle("Recolher"));
  expect(screen.queryByRole("list", { name: "Tarefas de Plano a" })).toBeNull();
  fireEvent.click(toggle("Expandir"));
  expect(screen.getByRole("list", { name: "Tarefas de Plano a" })).toBeTruthy();
  expect(occurrenceCalls()).toBe(1);
});

test("'Expandir tudo' becomes 'Recolher tudo' and is absent without plans", async () => {
  await renderPlans();
  fireEvent.click(screen.getByRole("button", { name: "Expandir tudo" }));
  await screen.findByText("Tarefa de b");
  fireEvent.click(screen.getByRole("button", { name: "Recolher tudo" }));
  expect(toggle("Expandir")).toBeTruthy();
  cleanup();
  plans = [];
  await renderPlans();
  expect(screen.queryByRole("button", { name: "Expandir tudo" })).toBeNull();
});

test("an expanded plan without tasks says 'Nenhuma tarefa neste plano ainda.'", async () => {
  emptyPlans = ["a"];
  await renderPlans();
  fireEvent.click(toggle("Expandir"));
  await screen.findByText("Nenhuma tarefa neste plano ainda.");
});

test("a next page shows 'Ver todas as tarefas', which opens the plan", async () => {
  await renderPlans();
  fireEvent.click(toggle("Expandir"));
  await screen.findByText("Tarefa de a");
  expect(
    screen.queryByRole("button", { name: "Ver todas as tarefas de Plano a" }),
  ).toBeNull();
  cleanup();
  nextTasks = "next";
  await renderPlans();
  fireEvent.click(toggle("Expandir"));
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Ver todas as tarefas de Plano a",
    }),
  );
  await waitFor(() =>
    expect(setOpenPlan).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: "a" }),
    ),
  );
});

test("the menu moves plans and stops at both ends of the list", async () => {
  await renderPlans();
  const item = (name: string) =>
    screen.getByRole<HTMLButtonElement>("menuitem", { name });
  fireEvent.click(screen.getByRole("button", { name: "Opções de Plano b" }));
  expect(item("Mover Plano b para baixo").disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Opções de Plano b" }));
  fireEvent.click(screen.getByRole("button", { name: "Opções de Plano a" }));
  expect(item("Mover Plano a para cima").disabled).toBe(true);
  fireEvent.click(item("Mover Plano a para baixo"));
  await waitFor(() => {
    const order = fetchMock.mock.calls.find(([url]) =>
      String(url).endsWith("/plans/order"),
    );
    const init = order?.[1] as RequestInit | undefined;
    expect(JSON.parse(String(init?.body))).toMatchObject({
      id: "a",
      targetId: "b",
      placement: "after",
    });
  });
  await waitFor(() =>
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "Opções de Plano a",
    ),
  );
});

test("two expanded plans produce no duplicate ids", async () => {
  await renderPlans();
  fireEvent.click(screen.getByRole("button", { name: "Expandir tudo" }));
  await screen.findByText("Tarefa de a");
  await screen.findByText("Tarefa de b");
  const ids = Array.from(document.querySelectorAll("[id]"), ({ id }) => id);
  expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
  expect(
    within(screen.getByRole("list", { name: "Tarefas de Plano b" })).getByText(
      "Tarefa de b",
    ),
  ).toBeTruthy();
});
