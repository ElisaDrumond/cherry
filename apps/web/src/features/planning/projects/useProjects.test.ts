// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import * as api from "./projects-api";
import type { ProjectDetail } from "./projects-api";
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
  const { result } = renderHook(() => useProjects(onSessionEnded, onNotice));

  act(() => result.current.select("a"));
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
  act(() => result.current.select(null));
  act(() => result.current.select("b"));
  await waitFor(() => expect(result.current.detail?.id).toBe("b"));
  await act(async () => {
    respond(detail("a", "late"));
    await refresh;
  });

  expect(result.current.detail?.id).toBe("b");
  expect(result.current.detailLoading).toBe(false);
});
