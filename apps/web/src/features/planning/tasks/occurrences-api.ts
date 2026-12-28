import { request } from "../../../shared/api/http.ts";
import { integer, isDay, readTask, record, textOrNull } from "./tasks-api.ts";
import type {
  OccurrenceStatus,
  SeriesDate,
  Task,
  TaskDetail,
  TaskPage,
  TaskState,
} from "./tasks-api.ts";

export type OccurrenceFilter = OccurrenceStatus | "all";

// The API lists occurrences; screens show each one as its task.
function readItem(value: unknown, actionPlanId: string | null): Task {
  if (!record(value) || !record(value.task))
    throw new Error("Não foi possível ler a tarefa.");
  return readTask({ ...value.task, occurrence: value }, actionPlanId);
}

function occurrencePath(task: Task) {
  if (!task.occurrence) throw new Error("Tarefa sem ocorrência.");
  return `/occurrences/${encodeURIComponent(task.occurrence.id)}`;
}

function sameOccurrence(result: Task, task: Task) {
  if (result.id !== task.id || result.occurrence?.id !== task.occurrence?.id)
    throw new Error("Tarefa inesperada.");
  return result;
}

export async function listOccurrences(
  actionPlanId: string | null,
  state: TaskState,
  status: OccurrenceFilter,
  cursor: string | null,
): Promise<TaskPage> {
  const query = new URLSearchParams({
    actionPlanId: actionPlanId ?? "null",
    state,
    status,
  });
  if (cursor) query.set("cursor", cursor);
  const value = await request(`/occurrences?${query}`);
  if (
    !record(value) ||
    !Array.isArray(value.items) ||
    !textOrNull(value.nextCursor) ||
    (value.nextCursor !== null && value.nextCursor === cursor)
  )
    throw new Error("Não foi possível ler a lista de tarefas.");
  return {
    items: value.items.map((item: unknown) => readItem(item, actionPlanId)),
    nextCursor: value.nextCursor,
  };
}

function readSeriesDate(value: unknown): SeriesDate | null {
  if (value === null) return null;
  if (
    !record(value) ||
    typeof value.id !== "string" ||
    !isDay(value.plannedDate)
  )
    throw new Error("Não foi possível ler as datas da tarefa.");
  return { id: value.id, plannedDate: value.plannedDate };
}

export async function getOccurrence(task: Task): Promise<TaskDetail> {
  const value = await request(occurrencePath(task));
  if (!record(value) || !integer(value.futureSessions))
    throw new Error("Não foi possível consultar o impacto da tarefa.");
  return {
    ...sameOccurrence(readItem(value, task.actionPlanId), task),
    futureSessions: value.futureSessions,
    previous: readSeriesDate(value.previous),
    next: readSeriesDate(value.next),
  };
}

export async function updateOccurrence(
  task: Task,
  fields: { status: OccurrenceStatus; expectedFutureSessions?: number },
): Promise<Task> {
  const value = await request(occurrencePath(task), "PATCH", {
    ...fields,
    version: task.occurrence?.version,
  });
  return sameOccurrence(readItem(value, task.actionPlanId), task);
}

export async function markChecklistItem(
  task: Task,
  itemId: string,
  isDone: boolean,
): Promise<Task> {
  const value = await request(
    `${occurrencePath(task)}/checklist/${encodeURIComponent(itemId)}`,
    "PATCH",
    { version: task.occurrence?.version, isDone },
  );
  return sameOccurrence(readItem(value, task.actionPlanId), task);
}
