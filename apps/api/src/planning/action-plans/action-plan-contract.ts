import { Buffer } from "node:buffer";
import { BadRequestException } from "@nestjs/common";
import { areaId, readAreaMove } from "../areas/area-contract";
import {
  readProjectCreate,
  readProjectPatch,
  readProjectQuery,
} from "../projects/project-contract";
import type {
  ProjectFields,
  ProjectPatch,
  ProjectQuery,
} from "../projects/project-contract";

// Shared planning fields keep the same validation as projects; project-only
// fields are rejected here before delegating to the existing validators.
export type ActionPlanFields = Pick<
  ProjectFields,
  "title" | "description" | "startDate" | "dueDate" | "status"
>;
export type ActionPlanPatch = Partial<ActionPlanFields> &
  Pick<ProjectPatch, "version" | "expectedFutureSessions">;
export type ActionPlanMove = ReturnType<typeof readAreaMove>;
type PlanCursor = {
  projectId: string;
  status: ProjectQuery["status"];
  position: number;
  id: string;
};
export type ActionPlanQuery = {
  status: ProjectQuery["status"];
  limit: number;
  after?: PlanCursor;
};
const FIELDS = ["title", "description", "startDate", "dueDate", "status"];

function record(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new BadRequestException();
  const data = value as Record<string, unknown>;
  if (Object.keys(data).some((key) => !keys.includes(key)))
    throw new BadRequestException();
  return data;
}

export const actionPlanId = areaId;

export function readActionPlanCreate(body: unknown): ActionPlanFields {
  return readProjectCreate(record(body, FIELDS));
}

export function readActionPlanPatch(body: unknown): ActionPlanPatch {
  return readProjectPatch(
    record(body, [...FIELDS, "version", "expectedFutureSessions"]),
  );
}

export const readActionPlanMove = readAreaMove;

export function encodeActionPlanCursor(cursor: PlanCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function readActionPlanQuery(
  query: unknown,
  projectId: string,
): ActionPlanQuery {
  const data = record(query, ["status", "limit", "cursor"]);
  const { status, limit } = readProjectQuery({
    status: data.status,
    limit: data.limit,
  });
  if (data.cursor === undefined) return { status, limit };
  if (
    typeof data.cursor !== "string" ||
    data.cursor.length > 512 ||
    !/^[A-Za-z0-9_-]+$/.test(data.cursor)
  )
    throw new BadRequestException();
  try {
    const bytes = Buffer.from(data.cursor, "base64url");
    if (bytes.toString("base64url") !== data.cursor)
      throw new BadRequestException();
    const cursor = record(JSON.parse(bytes.toString("utf8")) as unknown, [
      "projectId",
      "status",
      "position",
      "id",
    ]);
    if (
      cursor.projectId !== projectId ||
      cursor.status !== status ||
      typeof cursor.position !== "number" ||
      !Number.isInteger(cursor.position) ||
      cursor.position < 0 ||
      cursor.position > 2147483647
    )
      throw new BadRequestException();
    return {
      status,
      limit,
      after: {
        projectId,
        status,
        position: cursor.position,
        id: actionPlanId(cursor.id),
      },
    };
  } catch {
    throw new BadRequestException();
  }
}
