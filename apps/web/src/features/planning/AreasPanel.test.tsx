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
import { installDialog } from "../../test/dialog";
import * as api from "./areas-api";
import type { Area } from "./areas-api";
import { AreasPanel } from "./AreasPanel";
import type { Project } from "./projects/projects-api";

vi.mock("./areas-api", async (original) => ({
  ...(await original<typeof api>()),
  listActiveAreas: vi.fn(),
  listAreas: vi.fn(),
  moveArea: vi.fn(),
}));

const instant = "2026-12-20T15:00:00.000Z";
const area = (id: string, archivedAt: string | null = null): Area => ({
  id,
  name: `Área ${id}`,
  color: null,
  position: 0,
  archivedAt,
  createdAt: instant,
  updatedAt: instant,
  version: 1,
});
const project = (id: string, areaId: string | null): Project => ({
  id,
  title: `Projeto ${id}`,
  areaId,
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
});

let areas: Area[];
const onOpenProject = vi.fn();
const onShowProjects = vi.fn();
const onSessionEnded = vi.fn();
const onNotice = vi.fn();
const onChanged = vi.fn();
beforeEach(() => {
  installDialog();
  vi.resetAllMocks();
  areas = [area("a"), area("b"), area("c")];
  vi.mocked(api.listActiveAreas).mockImplementation(async () => ({
    items: areas,
    nextCursor: null,
  }));
  vi.mocked(api.listAreas).mockImplementation(async () => ({
    items: [area("z", instant)],
    nextCursor: null,
  }));
  vi.mocked(api.moveArea).mockImplementation(async (moved, target, place) => {
    const rest = areas.filter(({ id }) => id !== moved.id);
    const index = rest.findIndex(({ id }) => id === target.id);
    rest.splice(place === "before" ? index : index + 1, 0, moved);
    areas = rest;
  });
});
afterEach(cleanup);

function open(projects: Project[] = []) {
  render(
    <AreasPanel
      projects={projects}
      onOpenProject={onOpenProject}
      onShowProjects={onShowProjects}
      onSessionEnded={onSessionEnded}
      onNotice={onNotice}
      onChanged={onChanged}
    />,
  );
}
async function row(id: string) {
  const item = (await screen.findByText(`Área ${id}`)).closest("li");
  if (!item) throw new Error(`Missing row ${id}`);
  return within(item);
}
const names = () =>
  screen.getAllByText(/^Área \w$/).map((item) => item.textContent);
async function menu(id: string, action: string) {
  const trigger = (await row(id)).getByRole("button", {
    name: `Opções de Área ${id}`,
  });
  await waitFor(() => expect(trigger.hasAttribute("disabled")).toBe(false));
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole("menuitem", { name: action }));
}

test("an area with 5 projects lists 3 and 'e mais 2'", async () => {
  open(["1", "2", "3", "4", "5"].map((id) => project(id, "a")));
  const first = await row("a");
  expect(
    first
      .getAllByRole("button", { name: /Projeto|e mais/ })
      .map((item) => [item.textContent, item.getAttribute("aria-label")]),
  ).toEqual([
    ["Projeto 1", null],
    ["Projeto 2", null],
    ["Projeto 3", null],
    ["e mais 2", "e mais 2 projetos em Área a"],
  ]);
  fireEvent.click(first.getByRole("button", { name: "Projeto 2" }));
  expect(onOpenProject).toHaveBeenCalledExactlyOnceWith("2");
});

test("'e mais 2' opens Projetos filtered by that area", async () => {
  open(["1", "2", "3", "4", "5"].map((id) => project(id, "b")));
  fireEvent.click((await row("b")).getByRole("button", { name: /^e mais 2/ }));
  expect(onShowProjects).toHaveBeenCalledExactlyOnceWith("b");
});

test("an area without projects shows no empty line", async () => {
  open([project("1", null)]);
  expect((await row("a")).queryByRole("list")).toBeNull();
  expect(document.body.textContent).not.toContain("Nenhum projeto");
});

test("the menu moves an area and keeps focus on its row", async () => {
  open();
  await menu("b", "Mover Área b para cima");
  await waitFor(() => expect(names()).toEqual(["Área b", "Área a", "Área c"]));
  await waitFor(() =>
    expect(document.activeElement?.id).toBe("area-menu-trigger-b"),
  );
  await menu("b", "Mover Área b para baixo");
  await waitFor(() => expect(names()).toEqual(["Área a", "Área b", "Área c"]));
});

test("the ends of the list cannot move further", async () => {
  open();
  fireEvent.click(
    (await row("a")).getByRole("button", { name: "Opções de Área a" }),
  );
  expect(
    screen
      .getByRole("menuitem", { name: "Mover Área a para cima" })
      .hasAttribute("disabled"),
  ).toBe(true);
});

test("the arrows on the handle still reorder and keep it focused", async () => {
  open();
  const handle = (await row("a")).getByRole("button", {
    name: "Reordenar Área a",
  });
  fireEvent.keyDown(handle, { key: "ArrowDown" });
  await waitFor(() => expect(names()).toEqual(["Área b", "Área a", "Área c"]));
  await waitFor(() => expect(document.activeElement?.id).toBe("area-handle-a"));
});

test("archived areas offer no move", async () => {
  open();
  await row("a");
  fireEvent.change(screen.getByLabelText("Exibir"), {
    target: { value: "archived" },
  });
  const archived = await row("z");
  expect(archived.getByText("Arquivada")).toBeTruthy();
  fireEvent.click(archived.getByRole("button", { name: "Opções de Área z" }));
  expect(screen.queryByRole("menuitem", { name: /^Mover/ })).toBeNull();
});
