import { Buffer } from "node:buffer";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { areaId } from "../areas/area-contract";

export type ProjectStatus =
  "PLANNED" | "ACTIVE" | "PAUSED" | "COMPLETED" | "ARCHIVED";

type DatePrecision = "DAY" | "MONTH";
export type CivilBoundary = { date: Date; precision: DatePrecision };

export type ProjectFields = {
  title: string;
  areaId?: string | null;
  objective?: string | null;
  description?: string | null;
  color?: string | null;
  priority?: "LOW" | "MEDIUM" | "HIGH" | null;
  startDate?: CivilBoundary | null;
  dueDate?: CivilBoundary | null;
  status?: ProjectStatus;
};

export type ProjectPatch = Partial<ProjectFields> & {
  version: number;
  expectedFutureSessions?: number;
};

type ProjectFilter = ProjectStatus | "current" | "all";

type ProjectCursor = {
  status: ProjectFilter;
  area: string;
  createdAt: string;
  id: string;
};

export type ProjectQuery = {
  status: ProjectFilter;
  area: string;
  limit: number;
  after?: ProjectCursor;
};

const MUTABLE_FIELDS = [
  "title",
  "areaId",
  "objective",
  "description",
  "color",
  "priority",
  "startDate",
  "dueDate",
  "status",
];

function record(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new BadRequestException();
  const data = value as Record<string, unknown>;
  if (Object.keys(data).some((key) => !keys.includes(key)))
    throw new BadRequestException();
  return data;
}

export function projectId(value: unknown, legacyRead = false): string {
  try {
    return areaId(value);
  } catch {
    if (legacyRead) throw new NotFoundException();
    throw new BadRequestException();
  }
}

function title(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 120)
    throw new BadRequestException();
  return value.trim();
}

function optionalText(value: unknown, max: number): string | null {
  if (value === null) return null;
  if (typeof value !== "string" || value.trim().length > max)
    throw new BadRequestException();
  return value.trim() || null;
}

function color(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value))
    throw new BadRequestException();
  return value.toUpperCase();
}

function priority(value: unknown): ProjectFields["priority"] {
  if (
    value !== null &&
    value !== "LOW" &&
    value !== "MEDIUM" &&
    value !== "HIGH"
  )
    throw new BadRequestException();
  return value;
}

function status(value: unknown): ProjectStatus {
  if (
    value !== "PLANNED" &&
    value !== "ACTIVE" &&
    value !== "PAUSED" &&
    value !== "COMPLETED" &&
    value !== "ARCHIVED"
  )
    throw new BadRequestException();
  return value;
}

function integer(value: unknown, min: number): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < min ||
    value > 2147483647
  )
    throw new BadRequestException();
  return value;
}

export function readCivilBoundary(value: unknown): CivilBoundary | null {
  if (value === null) return null;
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}(?:-\d{2})?$/.test(value) ||
    value.startsWith("0000")
  )
    throw new BadRequestException();
  const precision = value.length === 7 ? "MONTH" : "DAY";
  const anchor = precision === "MONTH" ? `${value}-01` : value;
  const date = new Date(`${anchor}T00:00:00.000Z`);
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== anchor
  )
    throw new BadRequestException();
  return { date, precision };
}

export function formatCivilBoundary(
  date: Date | null,
  precision: DatePrecision | null,
): string | null {
  if (!date || !precision) return null;
  return date.toISOString().slice(0, precision === "MONTH" ? 7 : 10);
}

export function civilToday(timezone: string, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** A monthly forecast is still available until the end of its civil month. */
export function validateNewStartDate(
  start: CivilBoundary | null | undefined,
  current: CivilBoundary | null,
  timezone: string,
  now = new Date(),
) {
  if (!start) return;
  const value = formatCivilBoundary(start.date, start.precision);
  if (
    value ===
    formatCivilBoundary(current?.date ?? null, current?.precision ?? null)
  )
    return;
  const today = civilToday(timezone, now);
  if (value && value < today.slice(0, start.precision === "MONTH" ? 7 : 10)) {
    throw new BadRequestException(
      "O início previsto não pode ser anterior a hoje.",
    );
  }
}

export function validatePeriod(
  start: CivilBoundary | null | undefined,
  due: CivilBoundary | null | undefined,
) {
  if (!start || !due) return;
  const last = new Date(due.date);
  if (due.precision === "MONTH") last.setUTCMonth(last.getUTCMonth() + 1, 0);
  if (start.date.getTime() > last.getTime()) throw new BadRequestException();
}

function fields(data: Record<string, unknown>): Partial<ProjectFields> {
  const result: Partial<ProjectFields> = {};
  if (Object.hasOwn(data, "title")) result.title = title(data.title);
  if (Object.hasOwn(data, "areaId"))
    result.areaId = data.areaId === null ? null : areaId(data.areaId);
  if (Object.hasOwn(data, "objective"))
    result.objective = optionalText(data.objective, 2000);
  if (Object.hasOwn(data, "description"))
    result.description = optionalText(data.description, 10000);
  if (Object.hasOwn(data, "color")) result.color = color(data.color);
  if (Object.hasOwn(data, "priority"))
    result.priority = priority(data.priority);
  if (Object.hasOwn(data, "startDate"))
    result.startDate = readCivilBoundary(data.startDate);
  if (Object.hasOwn(data, "dueDate"))
    result.dueDate = readCivilBoundary(data.dueDate);
  if (Object.hasOwn(data, "status")) result.status = status(data.status);
  return result;
}

export function readProjectCreate(body: unknown): ProjectFields {
  const data = record(body, MUTABLE_FIELDS);
  const input = { ...fields(data), title: title(data.title) };
  if (input.status && input.status !== "ACTIVE" && input.status !== "PLANNED")
    throw new BadRequestException();
  validatePeriod(input.startDate, input.dueDate);
  return input;
}

export function readProjectPatch(body: unknown): ProjectPatch {
  const data = record(body, [
    ...MUTABLE_FIELDS,
    "version",
    "expectedFutureSessions",
  ]);
  const input = fields(data);
  if (Object.keys(input).length === 0) throw new BadRequestException();
  const patch: ProjectPatch = { ...input, version: integer(data.version, 1) };
  if (Object.hasOwn(data, "expectedFutureSessions")) {
    if (patch.status !== "ARCHIVED") throw new BadRequestException();
    patch.expectedFutureSessions = integer(data.expectedFutureSessions, 0);
  }
  validatePeriod(patch.startDate, patch.dueDate);
  return patch;
}

export function encodeProjectCursor(cursor: ProjectCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

function readCursor(
  value: unknown,
  status: ProjectFilter,
  area: string,
): ProjectCursor {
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
      "status",
      "area",
      "createdAt",
      "id",
    ]);
    if (
      data.status !== status ||
      data.area !== area ||
      typeof data.createdAt !== "string" ||
      new Date(data.createdAt).toISOString() !== data.createdAt
    )
      throw new BadRequestException();
    return { status, area, createdAt: data.createdAt, id: projectId(data.id) };
  } catch {
    throw new BadRequestException();
  }
}

export function readProjectQuery(query: unknown): ProjectQuery {
  const data = record(query, ["status", "area", "limit", "cursor"]);
  const rawStatus = data.status ?? "current";
  const filter =
    rawStatus === "current" || rawStatus === "all"
      ? rawStatus
      : status(rawStatus);
  const rawArea = data.area ?? "all";
  const area =
    rawArea === "all" || rawArea === "none" ? rawArea : areaId(rawArea);
  const rawLimit = data.limit ?? "25";
  if (typeof rawLimit !== "string" || !/^\d{1,3}$/.test(rawLimit))
    throw new BadRequestException();
  const limit = integer(Number(rawLimit), 1);
  if (limit > 100) throw new BadRequestException();
  return {
    status: filter,
    area,
    limit,
    ...(data.cursor === undefined
      ? {}
      : { after: readCursor(data.cursor, filter, area) }),
  };
}

export function readProjectDelete(body: unknown) {
  const data = record(body, ["version", "confirmation"]);
  if (typeof data.confirmation !== "string") throw new BadRequestException();
  return {
    version: integer(data.version, 1),
    confirmation: data.confirmation,
  };
}
