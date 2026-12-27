// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installDialog } from "../../../test/dialog";
import type { Area } from "../areas-api";
import { ProjectForm } from "./ProjectForm";
import type { ProjectDetail } from "./projects-api";

const instant = "2026-12-20T15:00:00.000Z";
const area = (id: string, name: string, archivedAt: string | null): Area => ({
  id,
  name,
  color: "#819783",
  position: 0,
  archivedAt,
  createdAt: instant,
  updatedAt: instant,
  version: 1,
});
const project: ProjectDetail = {
  id: "p",
  title: "Aprender inglês",
  areaId: "old",
  area: null,
  objective: null,
  description: null,
  color: null,
  effectiveColor: null,
  priority: "URGENTE",
  startDate: null,
  dueDate: null,
  status: "PAUSED",
  createdAt: instant,
  updatedAt: instant,
  version: 1,
  futureSessions: 0,
  linkedPlans: 0,
};
const onSave = vi.fn();
const onUseLatest = vi.fn();
const onCancel = vi.fn();
beforeEach(() => {
  installDialog();
  vi.resetAllMocks();
  onSave.mockResolvedValue({ kind: "saved" });
});
afterEach(cleanup);

function open(value?: ProjectDetail) {
  render(
    <ProjectForm
      timezone="UTC"
      project={value}
      areas={[
        area("home", "Casa", null),
        area("old", "Antiga", instant),
        area("other", "Outra arquivada", instant),
      ]}
      pending={false}
      error=""
      onSave={onSave}
      onUseLatest={onUseLatest}
      onCancel={onCancel}
    />,
  );
}
const labels = (group: string) =>
  within(screen.getByRole("group", { name: group }))
    .getAllByRole("radio")
    .map((item) => item.closest("label")?.textContent);
const save = () =>
  fireEvent.click(screen.getByRole("button", { name: "Salvar projeto" }));

test("area, status and priority are visible options", () => {
  open();
  expect(labels("Área")).toEqual(["Sem área", "Casa"]);
  expect(labels("Status")).toEqual(["Planejado", "Ativo"]);
  expect(labels("Prioridade")).toEqual([
    "Sem prioridade",
    "Baixa",
    "Média",
    "Alta",
  ]);
  fireEvent.change(screen.getByLabelText("Nome (obrigatório)"), {
    target: { value: "Reformar" },
  });
  fireEvent.click(screen.getByRole("radio", { name: "Casa" }));
  fireEvent.click(screen.getByRole("radio", { name: "Planejado" }));
  fireEvent.click(screen.getByRole("radio", { name: "Alta" }));
  save();
  expect(onSave).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      title: "Reformar",
      areaId: "home",
      status: "PLANNED",
      priority: "HIGH",
    }),
    undefined,
  );
});

test("an old priority and an archived area survive an edit", () => {
  open(project);
  expect(labels("Área")).toEqual(["Sem área", "Casa", "Antiga (arquivada)"]);
  expect(labels("Prioridade").at(-1)).toBe("Valor anterior (URGENTE)");
  save();
  const fields: unknown = onSave.mock.calls[0]?.[0];
  expect(fields).toMatchObject({ areaId: "old", status: "PAUSED" });
  expect(fields).not.toHaveProperty("priority");
});

test("Escape closes the calendar first, then the form", () => {
  open();
  const start = screen.getByRole("button", { name: /^Início previsto/ });
  fireEvent.click(start);
  const calendar = screen.getByRole("group", { name: "Início previsto" });
  fireEvent.keyDown(within(calendar).getByText("Dia exato"), { key: "Escape" });
  expect(screen.queryByRole("group", { name: "Início previsto" })).toBeNull();
  expect(onCancel).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(start);
  fireEvent.keyDown(start, { key: "Escape" });
  expect(onCancel).toHaveBeenCalledTimes(1);
});
