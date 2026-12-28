import { Buffer } from "node:buffer";
import { BadRequestException } from "@nestjs/common";
import { areaId } from "../areas/area-contract";
import { readProjectPatch } from "../projects/project-contract";
import type { ProjectFields } from "../projects/project-contract";
import { readRecurrence } from "../recurrence/recurrence-contract";
import type { RecurrenceInput } from "../recurrence/recurrence-contract";

export type ChecklistInput = { id?: string; label: string };
export type TaskFields = {
  title: string;
  notes?: string | null;
  dueDate?: Date | null;
  priority?: ProjectFields["priority"];
  estimateMinutes?: number | null;
  checklist?: ChecklistInput[];
};
export type TaskCreate = TaskFields & {
  actionPlanId: string | null;
  recurrence?: RecurrenceInput;
};
export type TaskPatch = Partial<TaskFields> & {
  version: number;
  archived?: boolean;
  expectedFutureSessions?: number;
};
type TaskState = "active" | "archived" | "all";
type TaskCursor = {
  actionPlanId: string | null;
  state: TaskState;
  createdAt: string;
  id: string;
};
export type TaskQuery = {
  actionPlanId: string | null;
  state: TaskState;
  limit: number;
  after?: TaskCursor;
};

const FIELDS = [
  "title",
  "notes",
  "dueDate",
  "priority",
  "estimateMinutes",
  "checklist",
];
const MAX_CHECKLIST_ITEMS = 50;
const MAX_LABEL_LENGTH = 200;

export function record(
  value: unknown,
  keys: string[],
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new BadRequestException();
  const data = value as Record<string, unknown>;
  if (Object.keys(data).some((key) => !keys.includes(key)))
    throw new BadRequestException();
  return data;
}

export function integer(value: unknown, min: number): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < min ||
    value > 2147483647
  )
    throw new BadRequestException();
  return value;
}

export const taskId = areaId;

function readChecklist(value: unknown, allowIds: boolean): ChecklistInput[] {
  if (!Array.isArray(value) || value.length > MAX_CHECKLIST_ITEMS)
    throw new BadRequestException();
  const items = value.map((item: unknown) => {
    const data = record(item, allowIds ? ["id", "label"] : ["label"]);
    if (typeof data.label !== "string") throw new BadRequestException();
    const label = data.label.trim();
    if (!label || label.length > MAX_LABEL_LENGTH)
      throw new BadRequestException();
    return Object.hasOwn(data, "id")
      ? { id: taskId(data.id), label }
      : { label };
  });
  const ids = items.flatMap((item) => ("id" in item ? [item.id] : []));
  if (new Set(ids).size !== ids.length) throw new BadRequestException();
  return items;
}

// Title, text, priority and civil dates keep the validation used by projects.
function readFields(
  data: Record<string, unknown>,
  allowChecklistIds: boolean,
): Partial<TaskFields> {
  const shared: Record<string, unknown> = {};
  if (Object.hasOwn(data, "title")) shared.title = data.title;
  if (Object.hasOwn(data, "notes")) shared.description = data.notes;
  if (Object.hasOwn(data, "priority")) shared.priority = data.priority;
  if (Object.hasOwn(data, "dueDate")) shared.dueDate = data.dueDate;
  const result: Partial<TaskFields> = {};
  if (Object.keys(shared).length > 0) {
    const { title, description, priority, dueDate } = readProjectPatch({
      ...shared,
      version: 1,
    });
    if (title !== undefined) result.title = title;
    if (description !== undefined) result.notes = description;
    if (priority !== undefined) result.priority = priority;
    if (dueDate !== undefined) {
      if (dueDate && dueDate.precision !== "DAY")
        throw new BadRequestException();
      result.dueDate = dueDate?.date ?? null;
    }
  }
  if (Object.hasOwn(data, "estimateMinutes"))
    result.estimateMinutes =
      data.estimateMinutes === null ? null : integer(data.estimateMinutes, 1);
  if (Object.hasOwn(data, "checklist"))
    result.checklist = readChecklist(data.checklist, allowChecklistIds);
  return result;
}

export function readTaskCreate(body: unknown, now?: Date): TaskCreate {
  const data = record(body, [...FIELDS, "actionPlanId", "recurrence"]);
  const { title, ...fields } = readFields(data, false);
  if (title === undefined) throw new BadRequestException();
  const recurrence = Object.hasOwn(data, "recurrence")
    ? readRecurrence(data.recurrence, now)
    : undefined;
  // Each date of a series is its own due date.
  if (recurrence && fields.dueDate) throw new BadRequestException();
  return {
    ...fields,
    title,
    ...(recurrence ? { recurrence } : {}),
    actionPlanId:
      data.actionPlanId === undefined || data.actionPlanId === null
        ? null
        : taskId(data.actionPlanId),
  };
}

export function readTaskPatch(body: unknown): TaskPatch {
  const data = record(body, [
    ...FIELDS,
    "version",
    "archived",
    "expectedFutureSessions",
  ]);
  const patch: TaskPatch = {
    ...readFields(data, true),
    version: integer(data.version, 1),
  };
  if (Object.hasOwn(data, "archived")) {
    if (typeof data.archived !== "boolean") throw new BadRequestException();
    patch.archived = data.archived;
  }
  if (Object.keys(patch).length === 1) throw new BadRequestException();
  if (Object.hasOwn(data, "expectedFutureSessions")) {
    if (patch.archived !== true) throw new BadRequestException();
    patch.expectedFutureSessions = integer(data.expectedFutureSessions, 0);
  }
  return patch;
}

export function encodeTaskCursor(cursor: TaskCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

function readCursor(
  value: unknown,
  actionPlanId: string | null,
  state: TaskState,
): TaskCursor {
  if (
    typeof value !== "string" ||
    value.length > 512 ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  )
    throw new BadRequestException();
  try {
    const bytes = Buffer.from(value, "base64url");
    if (bytes.toString("base64url") !== value) throw new BadRequestException();
    const data = record(JSON.parse(bytes.toString("utf8")) as unknown, [
      "actionPlanId",
      "state",
      "createdAt",
      "id",
    ]);
    if (
      data.actionPlanId !== actionPlanId ||
      data.state !== state ||
      typeof data.createdAt !== "string" ||
      new Date(data.createdAt).toISOString() !== data.createdAt
    )
      throw new BadRequestException();
    return {
      actionPlanId,
      state,
      createdAt: data.createdAt,
      id: taskId(data.id),
    };
  } catch {
    throw new BadRequestException();
  }
}

export function readTaskQuery(query: unknown): TaskQuery {
  const data = record(query, ["actionPlanId", "state", "limit", "cursor"]);
  // The parent is explicit: "null" selects the Inbox.
  const actionPlanId =
    data.actionPlanId === "null" ? null : taskId(data.actionPlanId);
  const state = data.state ?? "active";
  if (state !== "active" && state !== "archived" && state !== "all")
    throw new BadRequestException();
  const rawLimit = data.limit ?? "25";
  if (typeof rawLimit !== "string" || !/^\d{1,3}$/.test(rawLimit))
    throw new BadRequestException();
  const limit = integer(Number(rawLimit), 1);
  if (limit > 100) throw new BadRequestException();
  return {
    actionPlanId,
    state,
    limit,
    ...(data.cursor === undefined
      ? {}
      : { after: readCursor(data.cursor, actionPlanId, state) }),
  };
}
