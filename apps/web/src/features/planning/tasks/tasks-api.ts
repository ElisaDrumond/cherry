import { request } from "../../../shared/api/http.ts";

export type TaskState = "active" | "archived";
export type OccurrenceStatus = "TODO" | "IN_PROGRESS" | "DONE" | "CANCELLED";
export type ChecklistItem = { id: string; label: string; position: number };
export type TaskOccurrence = {
  id: string;
  status: OccurrenceStatus;
  dueDate: string | null;
  completedAt: string | null;
  version: number;
};
export type Task = {
  id: string;
  actionPlanId: string | null;
  title: string;
  notes: string | null;
  dueDate: string | null;
  priority: string | null;
  estimateMinutes: number | null;
  archivedAt: string | null;
  checklist: ChecklistItem[];
  occurrence: TaskOccurrence | null;
  createdAt: string;
  updatedAt: string;
  version: number;
};
export type TaskDetail = Task & { futureSessions: number };
export type TaskPage = { items: Task[]; nextCursor: string | null };
export type TaskFields = {
  title: string;
  notes: string | null;
  dueDate: string | null;
  priority?: "LOW" | "MEDIUM" | "HIGH" | null;
  estimateMinutes: number | null;
  checklist: { id?: string; label: string }[];
};

const OCCURRENCE_STATUSES = [
  "TODO",
  "IN_PROGRESS",
  "DONE",
  "CANCELLED",
] as const;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function integer(value: unknown, min = 0): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min;
}
function textOrNull(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}
function instant(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
function dayOrNull(value: unknown): value is string | null {
  if (value === null) return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function readChecklistItem(value: unknown): ChecklistItem {
  if (
    !record(value) ||
    typeof value.id !== "string" ||
    typeof value.label !== "string" ||
    !integer(value.position)
  )
    throw new Error("Não foi possível ler o checklist.");
  return { id: value.id, label: value.label, position: value.position };
}

function readOccurrence(value: unknown): TaskOccurrence | null {
  if (value === null) return null;
  const status = record(value)
    ? OCCURRENCE_STATUSES.find((status) => status === value.status)
    : undefined;
  if (
    !record(value) ||
    !status ||
    typeof value.id !== "string" ||
    !dayOrNull(value.dueDate) ||
    (value.completedAt !== null && !instant(value.completedAt)) ||
    !integer(value.version, 1)
  )
    throw new Error("Não foi possível ler o estado da tarefa.");
  return {
    id: value.id,
    status,
    dueDate: value.dueDate,
    completedAt: value.completedAt,
    version: value.version,
  };
}

function readTask(value: unknown, actionPlanId: string | null): Task {
  if (
    !record(value) ||
    typeof value.id !== "string" ||
    value.actionPlanId !== actionPlanId ||
    typeof value.title !== "string" ||
    !textOrNull(value.notes) ||
    !dayOrNull(value.dueDate) ||
    !textOrNull(value.priority) ||
    (value.estimateMinutes !== null && !integer(value.estimateMinutes, 1)) ||
    (value.archivedAt !== null && !instant(value.archivedAt)) ||
    !Array.isArray(value.checklist) ||
    !instant(value.createdAt) ||
    !instant(value.updatedAt) ||
    !integer(value.version, 1)
  )
    throw new Error("Não foi possível ler a tarefa.");
  return {
    id: value.id,
    actionPlanId,
    title: value.title,
    notes: value.notes,
    dueDate: value.dueDate,
    priority: value.priority,
    estimateMinutes: value.estimateMinutes,
    archivedAt: value.archivedAt,
    checklist: value.checklist.map(readChecklistItem),
    occurrence: readOccurrence(value.occurrence),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    version: value.version,
  };
}

export async function listTasks(
  actionPlanId: string | null,
  state: TaskState,
  cursor: string | null,
): Promise<TaskPage> {
  const query = new URLSearchParams({
    actionPlanId: actionPlanId ?? "null",
    state,
  });
  if (cursor) query.set("cursor", cursor);
  const value = await request(`/tasks?${query}`);
  if (
    !record(value) ||
    !Array.isArray(value.items) ||
    !textOrNull(value.nextCursor) ||
    (value.nextCursor !== null && value.nextCursor === cursor)
  )
    throw new Error("Não foi possível ler a lista de tarefas.");
  return {
    items: value.items.map((item: unknown) => readTask(item, actionPlanId)),
    nextCursor: value.nextCursor,
  };
}

export async function getTask(
  actionPlanId: string | null,
  id: string,
): Promise<TaskDetail> {
  const value = await request(`/tasks/${encodeURIComponent(id)}`);
  if (!record(value) || !integer(value.futureSessions))
    throw new Error("Não foi possível consultar o impacto da tarefa.");
  const task = readTask(value, actionPlanId);
  if (task.id !== id) throw new Error("Tarefa inesperada.");
  return { ...task, futureSessions: value.futureSessions };
}

export async function createTask(
  actionPlanId: string | null,
  fields: TaskFields,
): Promise<Task> {
  return readTask(
    await request("/tasks", "POST", { ...fields, actionPlanId }),
    actionPlanId,
  );
}

export async function updateTask(
  task: Task,
  fields: Partial<TaskFields> & {
    archived?: boolean;
    expectedFutureSessions?: number;
  },
): Promise<Task> {
  const result = readTask(
    await request(`/tasks/${encodeURIComponent(task.id)}`, "PATCH", {
      ...fields,
      version: task.version,
    }),
    task.actionPlanId,
  );
  if (result.id !== task.id) throw new Error("Tarefa inesperada.");
  return result;
}
