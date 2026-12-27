// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installDialog } from "../../../test/dialog";
import { ProjectsPanel } from "./ProjectsPanel";

const instant = "2026-12-18T00:00:00.000Z";
const project = (id: string, title: string) => ({
  id,
  title,
  areaId: null,
  area: null,
  objective: `Objetivo de ${title}`,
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
  linkedPlans: 1,
});
const projects = [project("a", "Projeto A"), project("b", "Projeto B")];
const planOf = (projectId: string) => ({
  id: `plan-${projectId}`,
  projectId,
  title: `Plano de ${projectId.toUpperCase()}`,
  description: null,
  startDate: null,
  dueDate: null,
  status: "ACTIVE",
  position: 0,
  createdAt: instant,
  updatedAt: instant,
  version: 1,
  futureSessions: 0,
});

// Answers like the API; the clients and hooks under the panel stay real.
function respond(url: string) {
  const { pathname } = new URL(url, "http://cherry.invalid");
  const planId = pathname.match(/\/plans\/plan-(\w+)$/)?.[1];
  if (planId) return planOf(planId);
  const [, id, plans] = pathname.match(/\/projects\/([^/]+)(\/plans)?$/) ?? [];
  if (plans && id) return { items: [planOf(id)], nextCursor: null };
  if (id) return projects.find((item) => item.id === id);
  if (pathname.endsWith("/projects"))
    return { items: projects, nextCursor: null };
  return { items: [], nextCursor: null };
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  installDialog();
  fetchMock = vi.fn(async (url: string) => Response.json(respond(url)));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("scrollTo", vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function panel(projectId: string | null, onOpenProject = vi.fn()) {
  return (
    <ProjectsPanel
      timezone="America/Sao_Paulo"
      projectId={projectId}
      onOpenProject={onOpenProject}
      onSessionEnded={onSessionEnded}
      onNotice={onNotice}
      onChanged={onChanged}
    />
  );
}
const onSessionEnded = vi.fn();
const onNotice = vi.fn();
const onChanged = vi.fn();

test("changing projectId from outside closes the open plan and its dialogs", async () => {
  const { rerender } = render(panel("a"));
  fireEvent.click(
    await screen.findByRole("button", { name: "Ver plano Plano de A" }),
  );
  await screen.findByRole("heading", { level: 1, name: "Plano de A" });
  await waitFor(() =>
    expect(
      screen
        .getByRole("button", { name: "Opções de Plano de A" })
        .hasAttribute("disabled"),
    ).toBe(false),
  );
  fireEvent.click(screen.getByRole("button", { name: "Opções de Plano de A" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Editar Plano de A" }));
  await screen.findByRole("dialog");

  rerender(panel("b"));
  expect(screen.queryByRole("dialog")).toBeNull();
  await screen.findByRole("heading", { level: 1, name: "Projeto B" });
  await screen.findByRole("button", { name: "Ver plano Plano de B" });
  expect(document.body.textContent).not.toContain("Plano de A");
  expect(document.body.textContent).not.toContain("Projeto A");
});

test("an action still loading never opens over another project", async () => {
  const { rerender } = render(panel("a"));
  await screen.findByRole("heading", { level: 1, name: "Projeto A" });
  await screen.findByRole("button", { name: "Ver plano Plano de A" });
  let release: () => void = () => {};
  fetchMock.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = () => resolve(Response.json(projects[0]));
      }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Opções de Projeto A" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Editar Projeto A" }));
  rerender(panel("b"));
  await screen.findByRole("heading", { level: 1, name: "Projeto B" });
  release();
  await waitFor(() =>
    expect(
      screen
        .getByRole("button", { name: "Opções de Projeto B" })
        .hasAttribute("disabled"),
    ).toBe(false),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
});
