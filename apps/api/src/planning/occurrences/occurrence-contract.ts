import { BadRequestException } from "@nestjs/common";
import { OccurrenceStatus } from "../../generated/prisma/enums";
import {
  encodeTaskCursor,
  integer,
  readTaskQuery,
  record,
  taskId,
} from "../tasks/task-contract";
import type { TaskQuery } from "../tasks/task-contract";

type StatusFilter = OccurrenceStatus | "all";
export type OccurrenceQuery = TaskQuery & { status: StatusFilter };
export type OccurrencePatch = {
  version: number;
  status: OccurrenceStatus;
  expectedFutureSessions?: number;
};

export type ChecklistMark = { version: number; isDone: boolean };

const TRANSITIONS: Record<OccurrenceStatus, readonly OccurrenceStatus[]> = {
  TODO: ["IN_PROGRESS", "DONE", "CANCELLED"],
  IN_PROGRESS: ["TODO", "DONE", "CANCELLED"],
  DONE: ["TODO", "IN_PROGRESS"],
  CANCELLED: ["TODO"],
};

export const occurrenceId = taskId;

export function canTransition(from: OccurrenceStatus, to: OccurrenceStatus) {
  return TRANSITIONS[from].includes(to);
}

// Finishing work is what can leave reserved time behind.
export function isClosed(status: OccurrenceStatus) {
  return status === "DONE" || status === "CANCELLED";
}

function readStatus(value: unknown): OccurrenceStatus {
  const status = Object.values(OccurrenceStatus).find((item) => item === value);
  if (!status) throw new BadRequestException();
  return status;
}

export function readOccurrencePatch(body: unknown): OccurrencePatch {
  const data = record(body, ["version", "status", "expectedFutureSessions"]);
  const patch: OccurrencePatch = {
    version: integer(data.version, 1),
    status: readStatus(data.status),
  };
  if (Object.hasOwn(data, "expectedFutureSessions")) {
    if (!isClosed(patch.status)) throw new BadRequestException();
    patch.expectedFutureSessions = integer(data.expectedFutureSessions, 0);
  }
  return patch;
}

export function readChecklistMark(body: unknown): ChecklistMark {
  const data = record(body, ["version", "isDone"]);
  if (typeof data.isDone !== "boolean") throw new BadRequestException();
  return { version: integer(data.version, 1), isDone: data.isDone };
}

// The status prefix keeps a cursor bound to the filter that produced it.
export function encodeOccurrenceCursor(
  status: StatusFilter,
  cursor: Parameters<typeof encodeTaskCursor>[0],
) {
  return `${status}.${encodeTaskCursor(cursor)}`;
}

export function readOccurrenceQuery(query: unknown): OccurrenceQuery {
  const { status: rawStatus = "all", ...rest } = record(query, [
    "actionPlanId",
    "state",
    "status",
    "limit",
    "cursor",
  ]);
  const status = rawStatus === "all" ? "all" : readStatus(rawStatus);
  if (rest.cursor !== undefined) {
    const prefix = `${status}.`;
    if (typeof rest.cursor !== "string" || !rest.cursor.startsWith(prefix))
      throw new BadRequestException();
    rest.cursor = rest.cursor.slice(prefix.length);
  }
  return { ...readTaskQuery(rest), status };
}
