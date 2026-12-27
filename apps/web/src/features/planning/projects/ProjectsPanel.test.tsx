// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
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

function panel(
  projectId: string | null,
  onOpenProject: (id: string | null) => void = vi.fn(),
) {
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

test("arriving from an area filters the list, and the filter can be changed", async () => {
  render(
    <ProjectsPanel
      timezone="America/Sao_Paulo"
      projectId={null}
      initialArea="none"
      onOpenProject={vi.fn()}
      onSessionEnded={onSessionEnded}
      onNotice={onNotice}
      onChanged={onChanged}
    />,
  );
  await screen.findByRole("button", { name: "Ver projeto Projeto A" });
  const requested = () =>
    fetchMock.mock.calls
      .map(([url]) => String(url))
      .filter((url) => url.includes("/projects?"));
  expect(requested().every((url) => url.includes("area=none"))).toBe(true);
  fireEvent.change(screen.getByLabelText("Área"), { target: { value: "all" } });
  await waitFor(() => expect(requested().at(-1)).toContain("area=all"));
});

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

const openRow = (name: string) =>
  screen.findByRole("button", { name: `Ver projeto ${name}` });

// The real workspace owns the open project; this keeps only that part.
function Host({ initial = null }: { initial?: string | null }) {
  const [projectId, setProjectId] = useState(initial);
  return (
    <>
      <button type="button" onClick={() => setProjectId("b")}>
        Menu lateral
      </button>
      {panel(projectId, setProjectId)}
    </>
  );
}

test("opens as a list and switches to cards with aria-pressed", async () => {
  render(panel(null));
  await openRow("Projeto A");
  const pressed = (name: string) =>
    screen.getByRole("button", { name }).getAttribute("aria-pressed");
  expect([pressed("Lista"), pressed("Cards")]).toEqual(["true", "false"]);
  expect(document.querySelectorAll(".cherry-project-row")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Cards" }));
  expect([pressed("Lista"), pressed("Cards")]).toEqual(["false", "true"]);
  expect(document.querySelectorAll(".cherry-project-row")).toHaveLength(0);
  expect(await openRow("Projeto B")).toBeTruthy();
});

test("'Voltar para Projetos' restores filters, scroll and focus", async () => {
  render(<Host />);
  await openRow("Projeto A");
  fireEvent.change(screen.getByLabelText("Status"), {
    target: { value: "ACTIVE" },
  });
  const row = await openRow("Projeto A");
  vi.stubGlobal("scrollY", 480);
  fireEvent.click(row);
  await screen.findByRole("heading", { level: 1, name: "Projeto A" });
  await screen.findByRole("button", { name: "Ver plano Plano de A" });

  vi.mocked(window.scrollTo).mockClear();
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  fetchMock.mockImplementation(async (url: string) => {
    if (url.includes("/projects?")) await held;
    return Response.json(respond(url));
  });
  fireEvent.click(screen.getByRole("button", { name: "Voltar para Projetos" }));
  await screen.findByText("Carregando projetos…");
  expect(window.scrollTo).not.toHaveBeenCalled();
  release();
  const restored = await openRow("Projeto A");
  await waitFor(() => expect(document.activeElement).toBe(restored));
  expect(vi.mocked(window.scrollTo).mock.calls).toEqual([[0, 480]]);
  expect(screen.getByLabelText<HTMLSelectElement>("Status").value).toBe(
    "ACTIVE",
  );
});

test("a project opened from the sidebar goes back to the top of the list", async () => {
  render(<Host />);
  vi.stubGlobal("scrollY", 480);
  fireEvent.click(await openRow("Projeto A"));
  await screen.findByRole("heading", { level: 1, name: "Projeto A" });
  fireEvent.click(screen.getByRole("button", { name: "Menu lateral" }));
  await screen.findByRole("heading", { level: 1, name: "Projeto B" });
  vi.mocked(window.scrollTo).mockClear();
  fireEvent.click(screen.getByRole("button", { name: "Voltar para Projetos" }));
  const row = await openRow("Projeto B");
  await waitFor(() => expect(document.activeElement).toBe(row));
  expect(vi.mocked(window.scrollTo).mock.calls).toEqual([[0, 0]]);
});

test("from a plan, the link reads 'Voltar para Projeto A'", async () => {
  render(<Host initial="a" />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Ver plano Plano de A" }),
  );
  await screen.findByRole("heading", { level: 1, name: "Plano de A" });
  fireEvent.click(
    screen.getByRole("button", { name: "Voltar para Projeto A" }),
  );
  await screen.findByRole("heading", { level: 1, name: "Projeto A" });
  expect(
    screen.getByRole("button", { name: "Voltar para Projetos" }),
  ).toBeTruthy();
});

test("leaving a plan while the list reloads still returns focus to its row", async () => {
  render(<Host initial="a" />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Ver plano Plano de A" }),
  );
  await screen.findByRole("heading", { level: 1, name: "Plano de A" });
  const menu = screen.getByRole("button", { name: "Opções de Plano de A" });
  await waitFor(() => expect(menu.hasAttribute("disabled")).toBe(false));
  fireEvent.click(menu);
  fireEvent.click(screen.getByRole("menuitem", { name: "Editar Plano de A" }));
  await screen.findByRole("dialog");
  let release: () => void = () => {};
  fetchMock.mockImplementation((url: string) =>
    url.includes("/plans?")
      ? new Promise((resolve) => {
          release = () => resolve(Response.json(respond(url)));
        })
      : Promise.resolve(Response.json(respond(url))),
  );
  fireEvent.click(screen.getByRole("button", { name: "Salvar plano" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  fireEvent.click(
    screen.getByRole("button", { name: "Voltar para Projeto A" }),
  );
  await screen.findByRole("heading", { level: 1, name: "Projeto A" });
  release();
  const row = await screen.findByRole("button", {
    name: "Ver plano Plano de A",
  });
  await waitFor(() => expect(document.activeElement).toBe(row));
});

test("tells an empty workspace from filters without results", async () => {
  fetchMock.mockImplementation(async (url: string) =>
    Response.json(
      url.includes("/projects?")
        ? { items: [], nextCursor: null }
        : respond(url),
    ),
  );
  render(<Host />);
  await screen.findByRole("heading", {
    name: "Comece pelo que você quer realizar",
  });
  fireEvent.change(screen.getByLabelText("Status"), {
    target: { value: "PAUSED" },
  });
  await screen.findByText(/Nenhum projeto com esses filtros/);
  expect(screen.queryByText("Comece pelo que você quer realizar")).toBeNull();
});
