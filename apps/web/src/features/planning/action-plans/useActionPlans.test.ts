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
});
afterEach(cleanup);

test("loads the first page of plans", async () => {
  const result = await renderPlans();
  expect(result.current.page).toEqual({ items: [], nextCursor: null });
});

test("a saved plan reports plain success when the project refreshes", async () => {
  const result = await renderPlans();
  await act(async () => {
    expect(await result.current.save(fields)).toBe(true);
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
      expect(await result.current.save(fields)).toBe(true);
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
      await result.current.save(fields);
    });
    expect(onSessionEnded).toHaveBeenCalledTimes(1);
    expect(onProjectStale).not.toHaveBeenCalled();
    expect(result.current.error).toBe("");
  });
});

describe("when the change itself is not confirmed", () => {
  test("a failed check before saving never sends the change", async () => {
    const result = await renderPlans();
    refreshProject.mockRejectedValue(new TypeError("offline"));
    await act(async () => {
      expect(await result.current.save(fields)).toBe(false);
    });
    expect(api.createActionPlan).not.toHaveBeenCalled();
    expect(result.current.error).toContain("Não foi possível confirmar");
    expect(onProjectStale).not.toHaveBeenCalled();
  });

  test("a rejected save remains an error", async () => {
    const result = await renderPlans();
    vi.mocked(api.createActionPlan).mockRejectedValue(new AuthError(409));
    await act(async () => {
      expect(await result.current.save(fields)).toBe(false);
    });
    expect(result.current.error).toContain("mudou");
    expect(onNotice).not.toHaveBeenCalledWith("Plano criado.");
    expect(onProjectStale).not.toHaveBeenCalled();
  });
});
