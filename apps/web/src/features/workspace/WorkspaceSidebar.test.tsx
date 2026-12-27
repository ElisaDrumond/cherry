// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { Area } from "../planning/areas-api";
import type { Project } from "../planning/projects/projects-api";
import { WorkspaceSidebar } from "./WorkspaceSidebar";
import type { Place } from "./place";

afterEach(cleanup);

const area = { id: "area", name: "Saúde", color: null, archivedAt: null };
const project = (id: string, title: string) => ({
  id,
  title,
  areaId: "area",
  status: "ACTIVE",
});

function setup({
  place = { view: "projects", projectId: null },
  error = "",
}: { place?: Place; error?: string } = {}) {
  const handlers = {
    reload: vi.fn(),
    onNavigate: vi.fn(),
    onOpenProject: vi.fn(),
    onSignOut: vi.fn(),
  };
  render(
    <WorkspaceSidebar
      place={place}
      email="pessoa@example.invalid"
      busy={false}
      index={{
        projects: error
          ? []
          : ([
              project("a", "Correr 10 km"),
              project("b", "Dormir melhor"),
            ] as Project[]),
        areas: error ? [] : ([area] as Area[]),
        loading: false,
        error,
        reload: handlers.reload,
      }}
      onNavigate={handlers.onNavigate}
      onOpenProject={handlers.onOpenProject}
      onSignOut={handlers.onSignOut}
    />,
  );
  return handlers;
}

const button = (name: string) => screen.getByRole("button", { name });

test("marks the open project with aria-current='page'", () => {
  const { onOpenProject } = setup({
    place: { view: "projects", projectId: "b" },
  });
  expect(button("Dormir melhor").getAttribute("aria-current")).toBe("page");
  expect(button("Correr 10 km").getAttribute("aria-current")).toBeNull();
  // Only one item is the current page; its section stays highlighted.
  expect(button("Projetos").getAttribute("aria-current")).toBe("true");
  fireEvent.click(button("Correr 10 km"));
  expect(onOpenProject).toHaveBeenCalledWith("a");
});

test("an area collapses with aria-expanded and keeps its projects out of the tab order", () => {
  setup();
  expect(button("Saúde").getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(button("Saúde"));
  expect(button("Saúde").getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByText("Correr 10 km")).toBeNull();
  fireEvent.click(button("Saúde"));
  expect(button("Correr 10 km")).toBeTruthy();
});

test("a failed project list keeps Inbox, Projetos, Áreas and Conta working", () => {
  const { reload, onNavigate, onSignOut } = setup({
    error: "Não foi possível carregar seus projetos.",
  });
  expect(
    screen.getByText("Não foi possível carregar seus projetos."),
  ).toBeTruthy();
  fireEvent.click(button("Tentar novamente"));
  expect(reload).toHaveBeenCalledTimes(1);
  for (const name of ["Inbox", "Projetos", "Áreas"])
    fireEvent.click(button(name));
  const account = button("Conta de pessoa@example.invalid");
  for (const name of [
    "Visão geral",
    "Métodos de entrada",
    "Dispositivos conectados",
  ]) {
    fireEvent.click(account);
    fireEvent.click(screen.getByRole("menuitem", { name }));
  }
  expect(onNavigate.mock.calls.flat()).toEqual([
    "inbox",
    "projects",
    "areas",
    "overview",
    "methods",
    "devices",
  ]);
  fireEvent.click(account);
  fireEvent.click(screen.getByRole("menuitem", { name: "Sair" }));
  expect(onSignOut).toHaveBeenCalledTimes(1);
});
