// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { AuthError } from "../../../shared/api/http";
import * as api from "./projects-api";
import type { Project, ProjectDetail, ProjectFields } from "./projects-api";
import { useProjects } from "./useProjects";

vi.mock("./projects-api");
afterEach(cleanup);

test("a late refresh of the previous project never replaces the open one", async () => {
  const detail = (id: string, title = id) => ({ id, title }) as ProjectDetail;
  vi.mocked(api.listProjects).mockResolvedValue({
    items: [],
    nextCursor: null,
  });
  vi.mocked(api.listProjectAreas).mockResolvedValue([]);
  vi.mocked(api.getProject).mockImplementation(async (id) => detail(id));
  const onSessionEnded = vi.fn();
  const onNotice = vi.fn();
  const onChanged = vi.fn();
  const { result, rerender } = renderHook(
    ({ id }: { id: string | null }) =>
      useProjects(id, onSessionEnded, onNotice, onChanged),
    { initialProps: { id: "a" as string | null } },
  );

  await waitFor(() => expect(result.current.detail?.id).toBe("a"));
  vi.mocked(api.getProject).mockResolvedValueOnce(detail("a", "current"));
  await act(async () => {
    await result.current.refreshDetail();
  });
  expect(result.current.detail?.title).toBe("current");

  let respond: (project: ProjectDetail) => void = () => {};
  vi.mocked(api.getProject).mockReturnValueOnce(
    new Promise((resolve) => {
      respond = resolve;
    }),
  );
  const refresh = result.current.refreshDetail();
  rerender({ id: null });
  rerender({ id: "b" });
  await waitFor(() => expect(result.current.detail?.id).toBe("b"));
  await act(async () => {
    respond(detail("a", "late"));
    await refresh;
  });

  expect(result.current.detail?.id).toBe("b");
  expect(result.current.detailLoading).toBe(false);
});

test("only a confirmed change notifies the workspace", async () => {
  vi.mocked(api.listProjects).mockResolvedValue({
    items: [],
    nextCursor: null,
  });
  vi.mocked(api.listProjectAreas).mockResolvedValue([]);
  const onSessionEnded = vi.fn();
  const onNotice = vi.fn();
  const onChanged = vi.fn();
  const { result } = renderHook(() =>
    useProjects(null, onSessionEnded, onNotice, onChanged),
  );
  await waitFor(() => expect(result.current.loading).toBe(false));

  vi.mocked(api.createProject).mockRejectedValueOnce(new Error("offline"));
  await act(async () => {
    expect(await result.current.save({} as ProjectFields)).toEqual({
      kind: "failed",
    });
  });
  expect(onChanged).not.toHaveBeenCalled();

  vi.mocked(api.createProject).mockResolvedValueOnce({} as Project);
  await act(async () => {
    expect(await result.current.save({} as ProjectFields)).toEqual({
      kind: "saved",
    });
  });
  expect(onChanged).toHaveBeenCalledTimes(1);
});

test("409 on save returns the latest record and reports no generic error", async () => {
  vi.mocked(api.listProjects).mockResolvedValue({
    items: [],
    nextCursor: null,
  });
  vi.mocked(api.listProjectAreas).mockResolvedValue([]);
  const { result } = renderHook(() =>
    useProjects(null, vi.fn, vi.fn(), vi.fn()),
  );
  await waitFor(() => expect(result.current.loading).toBe(false));
  const project = { id: "a", version: 1 } as ProjectDetail;
  const latest = { id: "a", version: 2 } as ProjectDetail;
  vi.mocked(api.updateProject).mockRejectedValue(new AuthError(409));
  vi.mocked(api.getProject).mockResolvedValue(latest);
  await act(async () => {
    expect(await result.current.save({} as ProjectFields, project)).toEqual({
      kind: "conflict",
      latest,
    });
  });
  expect(result.current.error).toBe("");
  expect(result.current.stale).toBe(false);
  await act(async () => {
    await result.current.remove(project, "");
  });
  expect(result.current.stale).toBe(false);
  vi.mocked(api.deleteProject).mockRejectedValue(new AuthError(409));
  await act(async () => {
    await result.current.remove(project, "");
  });
  expect(result.current.stale).toBe(true);
});
