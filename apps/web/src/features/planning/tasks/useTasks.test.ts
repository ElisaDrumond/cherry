// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AuthError } from "../../../shared/api/http";
import * as occurrences from "./occurrences-api";
import * as api from "./tasks-api";
import type { Task, TaskFields, TaskPage } from "./tasks-api";
import { useTasks } from "./useTasks";

vi.mock("./tasks-api");
vi.mock("./occurrences-api");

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
  recurrence: null,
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
  vi.mocked(occurrences.listOccurrences).mockResolvedValue(empty);
  vi.mocked(api.createTask).mockResolvedValue(task);
  vi.mocked(api.updateTask).mockResolvedValue(task);
  vi.mocked(occurrences.updateOccurrence).mockResolvedValue(task);
  vi.mocked(occurrences.markChecklistItem).mockResolvedValue(task);
});
afterEach(cleanup);

test.each([
  ["Tarefa criada.", "save", [fields]],
  ["Tarefa atualizada.", "save", [fields, task]],
  ["Tarefa arquivada.", "archive", [detail]],
  ["Tarefa restaurada.", "restore", [task]],
  ["Tarefa marcada como pendente.", "changeStatus", [detail, "TODO"]],
  ["Tarefa em andamento.", "changeStatus", [detail, "IN_PROGRESS"]],
  ["Tarefa concluída.", "changeStatus", [detail, "DONE"]],
  ["Tarefa cancelada.", "changeStatus", [detail, "CANCELLED"]],
] as const)("%s reports success and reloads", async (notice, action, args) => {
  const success = action === "save" ? { kind: "saved" } : true;
  const { result } = await renderTasks();
  await act(async () => {
    const run = result.current[action] as (...args: unknown[]) => unknown;
    expect(await run(...args)).toEqual(success);
  });
  expect(onNotice).toHaveBeenLastCalledWith(notice);
  await waitFor(() =>
    expect(occurrences.listOccurrences).toHaveBeenCalledTimes(2),
  );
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

test.each([
  ["DONE", { status: "DONE", expectedFutureSessions: 2 }],
  ["CANCELLED", { status: "CANCELLED", expectedFutureSessions: 2 }],
  ["TODO", { status: "TODO" }],
] as const)("%s only sends sessions when it closes", async (status, body) => {
  const { result } = await renderTasks();
  await act(async () => {
    await result.current.changeStatus(detail, status);
  });
  expect(occurrences.updateOccurrence).toHaveBeenCalledWith(detail, body);
});

test("marking an item keeps the reviewed impact without notice or reload", async () => {
  const { result } = await renderTasks();
  await act(async () => {
    expect(await result.current.markItem(detail, "item-a", true)).toEqual(
      detail,
    );
  });
  expect(onNotice).not.toHaveBeenCalled();
  expect(occurrences.listOccurrences).toHaveBeenCalledTimes(1);
  vi.mocked(occurrences.markChecklistItem).mockRejectedValue(
    new AuthError(409, "OCCURRENCE_CLOSED"),
  );
  await act(async () => {
    expect(await result.current.markItem(detail, "item-a", true)).toBeNull();
  });
  expect(result.current.error).toContain("Reabra antes");
  await waitFor(() =>
    expect(occurrences.listOccurrences).toHaveBeenCalledTimes(2),
  );
});

test("the status filter restarts the list beside the archive filter", async () => {
  const { result } = await renderTasks();
  act(() => result.current.changeStatusFilter("DONE"));
  await waitFor(() =>
    expect(occurrences.listOccurrences).toHaveBeenLastCalledWith(
      "plan-a",
      "active",
      "DONE",
      null,
    ),
  );
});

test("a second submission is ignored while the first is pending", async () => {
  const { result } = await renderTasks();
  const response = deferred<Task>();
  vi.mocked(api.createTask).mockReturnValue(response.promise);
  await act(async () => {
    const first = result.current.save(fields);
    expect(await result.current.save(fields)).toEqual({ kind: "failed" });
    response.resolve(task);
    expect(await first).toEqual({ kind: "saved" });
  });
  expect(api.createTask).toHaveBeenCalledTimes(1);
  await act(async () => {
    expect(await result.current.save(fields)).toEqual({ kind: "saved" });
  });
});

test.each([
  [new AuthError(400), "Revise os campos"],
  [new AuthError(404), "mudou"],
  [new AuthError(409), "mudou"],
  [new AuthError(409, "CHECKLIST_ITEM_HAS_HISTORY"), "item já marcado"],
  [new AuthError(409, "INVALID_OCCURRENCE_TRANSITION"), "estado atual"],
  [new TypeError("offline"), "confira a lista"],
])("%s keeps the form open with its reason", async (failure, message) => {
  const { result } = await renderTasks();
  vi.mocked(api.createTask).mockRejectedValue(failure);
  await act(async () => {
    expect(await result.current.save(fields)).toEqual({ kind: "failed" });
  });
  expect(result.current.error).toContain(message);
  expect(result.current.pending).toBe(false);
  expect(onSessionEnded).not.toHaveBeenCalled();
});

test("an expired session ends the session on read and write", async () => {
  const { result } = await renderTasks();
  vi.mocked(api.createTask).mockRejectedValue(new AuthError(401));
  await act(async () => {
    expect(await result.current.save(fields)).toEqual({ kind: "failed" });
  });
  expect(onSessionEnded).toHaveBeenCalledTimes(1);
  expect(result.current.error).toBe("");
  vi.mocked(occurrences.listOccurrences).mockRejectedValue(new AuthError(401));
  act(() => result.current.reload());
  await waitFor(() => expect(onSessionEnded).toHaveBeenCalledTimes(2));
});

test("a change confirmed after leaving the screen is still reported", async () => {
  const { result, unmount } = await renderTasks();
  const response = deferred<Task>();
  vi.mocked(api.createTask).mockReturnValue(response.promise);
  let saving: Promise<unknown> = Promise.resolve();
  act(() => {
    saving = result.current.save(fields);
  });
  unmount();
  response.resolve(task);
  expect(await saving).toEqual({ kind: "saved" });
  expect(onNotice).toHaveBeenLastCalledWith("Tarefa criada.");
  expect(occurrences.listOccurrences).toHaveBeenCalledTimes(1);
});

test("a late page never replaces the selected filter", async () => {
  const late = deferred<TaskPage>();
  vi.mocked(occurrences.listOccurrences).mockReturnValueOnce(late.promise);
  const { result } = renderHook(() => useTasks(null, onSessionEnded, onNotice));
  act(() => result.current.changeFilter("archived"));
  await waitFor(() => expect(result.current.page).toEqual(empty));
  await act(async () => late.resolve({ items: [task], nextCursor: null }));
  expect(result.current.page).toEqual(empty);
  expect(occurrences.listOccurrences).toHaveBeenLastCalledWith(
    null,
    "archived",
    "all",
    null,
  );
});

test("a failed list offers a retry", async () => {
  vi.mocked(occurrences.listOccurrences).mockRejectedValueOnce(
    new TypeError("offline"),
  );
  const { result } = await renderTasks();
  expect(result.current.loadError).toContain("carregar as tarefas");
  act(() => result.current.reload());
  await waitFor(() => expect(result.current.page).toEqual(empty));
});

test("409 on save returns the latest record and reports no generic error", async () => {
  const { result } = await renderTasks();
  const latest = { ...detail, title: "Read", version: 2 };
  vi.mocked(api.updateTask).mockRejectedValue(new AuthError(409));
  vi.mocked(api.getTask).mockResolvedValue(latest);
  await act(async () => {
    expect(await result.current.save(fields, task)).toEqual({
      kind: "conflict",
      latest,
    });
  });
  expect(result.current.error).toBe("");
  // The same version means something else refused it; the reason is shown.
  vi.mocked(api.getTask).mockResolvedValue(detail);
  await act(async () => {
    expect(await result.current.save(fields, task)).toEqual({ kind: "failed" });
  });
  expect(result.current.error).toContain("mudou");
});
