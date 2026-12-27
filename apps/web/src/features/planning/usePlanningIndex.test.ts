// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { usePlanningIndex } from "./usePlanningIndex";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const instant = "2026-12-18T00:00:00.000Z";
const project = (id: string) => ({
  id,
  title: `Projeto ${id}`,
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
});

function stubFetch(projects: (url: string) => Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.includes("/areas?")
        ? Response.json({ items: [], nextCursor: null })
        : projects(url),
    ),
  );
}

test("reads more than one page of projects", async () => {
  stubFetch((url) =>
    url.includes("cursor=next")
      ? Response.json({ items: [project("b")], nextCursor: null })
      : Response.json({ items: [project("a")], nextCursor: "next" }),
  );
  const { result } = renderHook(() => usePlanningIndex(vi.fn()));
  expect(result.current.loading).toBe(true);
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.projects.map(({ id }) => id)).toEqual(["a", "b"]);
  expect(result.current.error).toBe("");
});

test("a 401 ends the session", async () => {
  stubFetch(() => new Response(null, { status: 401 }));
  const onSessionEnded = vi.fn();
  renderHook(() => usePlanningIndex(onSessionEnded));
  await waitFor(() => expect(onSessionEnded).toHaveBeenCalledTimes(1));
});

test("a failure is reported and reload recovers", async () => {
  let failing = true;
  stubFetch(() =>
    failing
      ? new Response(null, { status: 500 })
      : Response.json({ items: [project("a")], nextCursor: null }),
  );
  const onSessionEnded = vi.fn();
  const { result } = renderHook(() => usePlanningIndex(onSessionEnded));
  await waitFor(() =>
    expect(result.current.error).toBe(
      "Não foi possível carregar seus projetos.",
    ),
  );
  failing = false;
  act(() => result.current.reload());
  await waitFor(() => expect(result.current.projects).toHaveLength(1));
  expect(result.current.error).toBe("");
  expect(onSessionEnded).not.toHaveBeenCalled();
});
