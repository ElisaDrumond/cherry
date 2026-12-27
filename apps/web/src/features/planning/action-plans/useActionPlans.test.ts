// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AuthError } from "../../../shared/api/http";
import type { ProjectDetail } from "../projects/projects-api";
import * as api from "./action-plans-api";
import type { ActionPlan, ActionPlanFields } from "./action-plans-api";
import { useActionPlans } from "./useActionPlans";

vi.mock("./action-plans-api");

const project = { id: "project-a", status: "ACTIVE" } as ProjectDetail;
const fields: ActionPlanFields = {
  title: "Study",
  description: null,
  startDate: null,
  dueDate: null,
  status: "ACTIVE",
};
const plan: ActionPlan = {
  ...fields,
  id: "plan-a",
  projectId: project.id,
  position: 0,
  version: 1,
  createdAt: "2026-12-23T12:00:00Z",
  updatedAt: "2026-12-23T12:00:00Z",
};

const onSessionEnded = vi.fn();
const onNotice = vi.fn();
const onProjectStale = vi.fn();
const refreshProject = vi.fn<() => Promise<ProjectDetail | null>>();

async function renderPlans() {
  const view = renderHook(() =>
    useActionPlans(
      project.id,
      onSessionEnded,
      onNotice,
      refreshProject,
      onProjectStale,
    ),
  );
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  return view.result;
}

beforeEach(() => {
  vi.resetAllMocks();
  refreshProject.mockResolvedValue(project);
  vi.mocked(api.listActionPlans).mockResolvedValue({
    items: [],
    nextCursor: null,
  });
  vi.mocked(api.createActionPlan).mockResolvedValue(plan);
  vi.mocked(api.updateActionPlan).mockResolvedValue(plan);
});
afterEach(cleanup);

test("loads the first page of plans", async () => {
  const result = await renderPlans();
  expect(result.current.page).toEqual({ items: [], nextCursor: null });
});

test("a saved plan reports plain success when the project refreshes", async () => {
  const result = await renderPlans();
  await act(async () => {
    expect(await result.current.save(fields)).toEqual({ kind: "saved" });
  });
  expect(onNotice).toHaveBeenLastCalledWith("Plano criado.");
  expect(onProjectStale).not.toHaveBeenCalled();
});

describe("when the refresh after a confirmed change fails", () => {
  test.each([
    ["network failure", new TypeError("offline")],
    ["server failure", new AuthError(503)],
  ])("%s keeps the success and reports stale data", async (_, failure) => {
    const result = await renderPlans();
    refreshProject.mockResolvedValueOnce(project).mockRejectedValue(failure);
    await act(async () => {
      expect(await result.current.save(fields)).toEqual({ kind: "saved" });
    });
    expect(api.createActionPlan).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBe("");
    expect(result.current.pending).toBe(false);
    expect(onNotice).toHaveBeenLastCalledWith(
      "Plano criado, mas não foi possível atualizar a tela. Recarregando os dados do projeto.",
    );
    expect(onProjectStale).toHaveBeenCalledTimes(1);
    expect(onSessionEnded).not.toHaveBeenCalled();
  });

  test("an expired session ends the session", async () => {
    const result = await renderPlans();
    refreshProject
      .mockResolvedValueOnce(project)
      .mockRejectedValue(new AuthError(401));
    await act(async () => {
      expect(await result.current.save(fields)).toEqual({ kind: "saved" });
    });
    expect(onSessionEnded).toHaveBeenCalledTimes(1);
    expect(onProjectStale).not.toHaveBeenCalled();
    expect(result.current.error).toBe("");
  });
});

type Plans = ReturnType<typeof useActionPlans>;
const other = { ...plan, id: "plan-b" };
describe.each([
  {
    notice: "Plano atualizado",
    run: async (plans: Plans) =>
      (await plans.save(fields, plan)).kind === "saved",
    request: () => api.updateActionPlan,
    args: [plan, fields],
  },
  {
    notice: "Plano excluído",
    run: (plans: Plans) => plans.remove(plan),
    request: () => api.deleteActionPlan,
    args: [plan],
  },
  {
    notice: "Plano arquivado",
    run: (plans: Plans) => plans.transition(plan, { status: "ARCHIVED" }),
    request: () => api.updateActionPlan,
    args: [plan, { status: "ARCHIVED" }],
  },
  {
    notice: "Plano restaurado",
    run: (plans: Plans) => plans.transition(plan, { status: "PAUSED" }),
    request: () => api.updateActionPlan,
    args: [plan, { status: "PAUSED" }],
  },
  {
    notice: "Ordem dos planos atualizada",
    run: (plans: Plans) => plans.move(plan, other, "after"),
    request: () => api.moveActionPlan,
    args: [plan, other, "after"],
  },
])("$notice", ({ notice, run, request, args }) => {
  test.each([
    ["fresh", project, "."],
    [
      "stale",
      null,
      ", mas não foi possível atualizar a tela. Recarregando os dados do projeto.",
    ],
  ])("reports a %s project", async (_, refreshed, suffix) => {
    const result = await renderPlans();
    refreshProject.mockResolvedValueOnce(project).mockResolvedValue(refreshed);
    await act(async () => {
      expect(await run(result.current)).toBe(true);
    });
    expect(request()).toHaveBeenCalledTimes(1);
    expect(request()).toHaveBeenCalledWith(...args);
    expect(onNotice).toHaveBeenLastCalledWith(`${notice}${suffix}`);
    expect(onProjectStale).toHaveBeenCalledTimes(refreshed ? 0 : 1);
  });
});

describe("when the change itself is not confirmed", () => {
  test("a project that is no longer selected blocks the change", async () => {
    const result = await renderPlans();
    refreshProject.mockResolvedValue(null);
    await act(async () => {
      expect(await result.current.save(fields)).toEqual({ kind: "failed" });
    });
    expect(api.createActionPlan).not.toHaveBeenCalled();
    expect(result.current.error).toContain("mudou");
    expect(onProjectStale).not.toHaveBeenCalled();
  });

  test("a failed check before saving never sends the change", async () => {
    const result = await renderPlans();
    refreshProject.mockRejectedValue(new TypeError("offline"));
    await act(async () => {
      expect(await result.current.save(fields)).toEqual({ kind: "failed" });
    });
    expect(api.createActionPlan).not.toHaveBeenCalled();
    expect(result.current.error).toContain("Não foi possível confirmar");
    expect(onProjectStale).not.toHaveBeenCalled();
  });

  test("deleting a plan with tasks explains the reason", async () => {
    const result = await renderPlans();
    vi.mocked(api.deleteActionPlan).mockRejectedValue(
      new AuthError(409, "PLAN_HAS_TASKS"),
    );
    await act(async () => {
      expect(await result.current.remove(plan)).toBe(false);
    });
    expect(result.current.error).toBe(
      "Este plano tem tarefas vinculadas e não pode ser excluído. Arquive-o para preservar o histórico.",
    );
  });

  test("a rejected save remains an error", async () => {
    const result = await renderPlans();
    vi.mocked(api.createActionPlan).mockRejectedValue(new AuthError(409));
    await act(async () => {
      expect(await result.current.save(fields)).toEqual({ kind: "failed" });
    });
    expect(result.current.error).toContain("mudou");
    expect(onNotice).not.toHaveBeenCalledWith("Plano criado.");
    expect(onProjectStale).not.toHaveBeenCalled();
  });
});

describe("when the plan changed elsewhere", () => {
  const latest = { ...plan, title: "Read", version: 2, futureSessions: 0 };

  test("409 on save returns the latest record and reports no generic error", async () => {
    const result = await renderPlans();
    vi.mocked(api.updateActionPlan).mockRejectedValue(new AuthError(409));
    vi.mocked(api.getActionPlan).mockResolvedValue(latest);
    await act(async () => {
      expect(await result.current.save(fields, plan)).toEqual({
        kind: "conflict",
        latest,
      });
    });
    expect(result.current.error).toBe("");
    expect(result.current.pending).toBe(false);
  });

  test("a refused confirmation is stale until the review is refreshed", async () => {
    const result = await renderPlans();
    vi.mocked(api.updateActionPlan).mockRejectedValue(new AuthError(409));
    await act(async () => {
      await result.current.transition(plan, { status: "ARCHIVED" });
    });
    expect(result.current.stale).toBe(true);
    vi.mocked(api.getActionPlan).mockResolvedValue(latest);
    await act(async () => {
      await result.current.loadForAction(plan.id);
    });
    expect(result.current.stale).toBe(false);
  });

  test("a plan with tasks is refused, not stale", async () => {
    const result = await renderPlans();
    vi.mocked(api.deleteActionPlan).mockRejectedValue(
      new AuthError(409, "PLAN_HAS_TASKS"),
    );
    await act(async () => {
      await result.current.remove(plan);
    });
    expect(result.current.stale).toBe(false);
  });
});
