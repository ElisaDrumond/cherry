// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AuthError } from "../../../shared/api/http";
import * as api from "./tasks-api";
import type { Task, TaskFields, TaskPage } from "./tasks-api";
import { useTasks } from "./useTasks";

vi.mock("./tasks-api");

const fields: TaskFields = {
  title: "Study",
  notes: null,
  dueDate: null,
  priority: null,
  estimateMinutes: null,
  checklist: [],
};
const task: Task = {
  id: "task-a",
  actionPlanId: "plan-a",
  title: "Study",
  notes: null,
  dueDate: null,
  priority: null,
  estimateMinutes: null,
  archivedAt: null,
  checklist: [],
  occurrence: null,
  createdAt: "2026-12-26T12:00:00Z",
  updatedAt: "2026-12-26T12:00:00Z",
  version: 1,
};
const detail = { ...task, futureSessions: 2 };
const empty: TaskPage = { items: [], nextCursor: null };
const onSessionEnded = vi.fn();
const onNotice = vi.fn();

async function renderTasks() {
  const view = renderHook(() => useTasks("plan-a", onSessionEnded, onNotice));
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  return view;
}
function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.listTasks).mockResolvedValue(empty);
  vi.mocked(api.createTask).mockResolvedValue(task);
  vi.mocked(api.updateTask).mockResolvedValue(task);
});
afterEach(cleanup);

test.each([
  ["Tarefa criada.", "save", [fields]],
  ["Tarefa atualizada.", "save", [fields, task]],
  ["Tarefa arquivada.", "archive", [detail]],
  ["Tarefa restaurada.", "restore", [task]],
] as const)("%s reports success and reloads", async (notice, action, args) => {
  const { result } = await renderTasks();
  await act(async () => {
    const run = result.current[action] as (...args: unknown[]) => unknown;
    expect(await run(...args)).toBe(true);
  });
  expect(onNotice).toHaveBeenLastCalledWith(notice);
  await waitFor(() => expect(api.listTasks).toHaveBeenCalledTimes(2));
  expect(result.current.error).toBe("");
});

test("archiving sends the reviewed number of sessions", async () => {
  const { result } = await renderTasks();
  await act(async () => {
    await result.current.archive(detail);
  });
  expect(api.updateTask).toHaveBeenCalledWith(detail, {
    archived: true,
    expectedFutureSessions: 2,
  });
});

test("a second submission is ignored while the first is pending", async () => {
  const { result } = await renderTasks();
  const response = deferred<Task>();
  vi.mocked(api.createTask).mockReturnValue(response.promise);
  await act(async () => {
    const first = result.current.save(fields);
    expect(await result.current.save(fields)).toBe(false);
    response.resolve(task);
    expect(await first).toBe(true);
  });
  expect(api.createTask).toHaveBeenCalledTimes(1);
  await act(async () => {
    expect(await result.current.save(fields)).toBe(true);
  });
});

test.each([
  [new AuthError(400), "Revise os campos"],
  [new AuthError(404), "mudou"],
  [new AuthError(409), "mudou"],
  [new AuthError(409, "CHECKLIST_ITEM_HAS_HISTORY"), "item já marcado"],
  [new TypeError("offline"), "confira a lista"],
])("%s keeps the form open with its reason", async (failure, message) => {
  const { result } = await renderTasks();
  vi.mocked(api.createTask).mockRejectedValue(failure);
  await act(async () => {
    expect(await result.current.save(fields)).toBe(false);
  });
  expect(result.current.error).toContain(message);
  expect(result.current.pending).toBe(false);
  expect(onSessionEnded).not.toHaveBeenCalled();
});

test("an expired session ends the session on read and write", async () => {
  const { result } = await renderTasks();
  vi.mocked(api.createTask).mockRejectedValue(new AuthError(401));
  await act(async () => {
    expect(await result.current.save(fields)).toBe(false);
  });
  expect(onSessionEnded).toHaveBeenCalledTimes(1);
  expect(result.current.error).toBe("");
  vi.mocked(api.listTasks).mockRejectedValue(new AuthError(401));
  act(() => result.current.reload());
  await waitFor(() => expect(onSessionEnded).toHaveBeenCalledTimes(2));
});

test("a change confirmed after leaving the screen is still reported", async () => {
  const { result, unmount } = await renderTasks();
  const response = deferred<Task>();
  vi.mocked(api.createTask).mockReturnValue(response.promise);
  let saving: Promise<boolean> = Promise.resolve(false);
  act(() => {
    saving = result.current.save(fields);
  });
  unmount();
  response.resolve(task);
  expect(await saving).toBe(true);
  expect(onNotice).toHaveBeenLastCalledWith("Tarefa criada.");
  expect(api.listTasks).toHaveBeenCalledTimes(1);
});

test("a late page never replaces the selected filter", async () => {
  const late = deferred<TaskPage>();
  vi.mocked(api.listTasks).mockReturnValueOnce(late.promise);
  const { result } = renderHook(() => useTasks(null, onSessionEnded, onNotice));
  act(() => result.current.changeFilter("archived"));
  await waitFor(() => expect(result.current.page).toEqual(empty));
  await act(async () => late.resolve({ items: [task], nextCursor: null }));
  expect(result.current.page).toEqual(empty);
  expect(api.listTasks).toHaveBeenLastCalledWith(null, "archived", null);
});

test("a failed list offers a retry", async () => {
  vi.mocked(api.listTasks).mockRejectedValueOnce(new TypeError("offline"));
  const { result } = await renderTasks();
  expect(result.current.loadError).toContain("carregar as tarefas");
  act(() => result.current.reload());
  await waitFor(() => expect(result.current.page).toEqual(empty));
});
