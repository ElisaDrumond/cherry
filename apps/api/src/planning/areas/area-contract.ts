import { Buffer } from "node:buffer";
import { BadRequestException } from "@nestjs/common";

export type AreaState = "active" | "archived" | "all";

export type AreaFields = {
  name: string;
  color?: string | null;
};

export type AreaPatch = Partial<AreaFields> & {
  version: number;
  archived?: boolean;
};

export type AreaMove = {
  id: string;
  version: number;
  targetId: string;
  targetVersion: number;
  placement: "before" | "after";
};

type AreaCursor = {
  state: AreaState;
  position: number;
  id: string;
};

export type AreaQuery = {
  state: AreaState;
  limit: number;
  after?: AreaCursor;
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function record(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new BadRequestException();

  const data = value as Record<string, unknown>;
  if (Object.keys(data).some((key) => !keys.includes(key)))
    throw new BadRequestException();
  return data;
}

export function areaId(value: unknown): string {
  if (typeof value !== "string" || !uuidPattern.test(value))
    throw new BadRequestException();
  return value.toLowerCase();
}

function name(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 120)
    throw new BadRequestException();
  return value.trim();
}

function color(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value))
    throw new BadRequestException();
  return value.toUpperCase();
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

export function readAreaCreate(body: unknown): AreaFields {
  const data = record(body, ["name", "color"]);
  return {
    name: name(data.name),
    ...(Object.hasOwn(data, "color") ? { color: color(data.color) } : {}),
  };
}

export function readAreaPatch(body: unknown): AreaPatch {
  const data = record(body, ["name", "color", "version", "archived"]);
  if (!Object.keys(data).some((key) => key !== "version"))
    throw new BadRequestException();
  const patch: AreaPatch = { version: integer(data.version, 1) };
  if (Object.hasOwn(data, "name")) patch.name = name(data.name);
  if (Object.hasOwn(data, "color")) patch.color = color(data.color);
  if (Object.hasOwn(data, "archived")) {
    if (typeof data.archived !== "boolean") throw new BadRequestException();
    patch.archived = data.archived;
  }
  return patch;
}

export function readAreaDelete(body: unknown): number {
  const data = record(body, ["version"]);
  return integer(data.version, 1);
}

export function readAreaMove(body: unknown): AreaMove {
  const data = record(body, [
    "id",
    "version",
    "targetId",
    "targetVersion",
    "placement",
  ]);
  const id = areaId(data.id);
  const targetId = areaId(data.targetId);
  if (
    id === targetId ||
    (data.placement !== "before" && data.placement !== "after")
  )
    throw new BadRequestException();
  return {
    id,
    version: integer(data.version, 1),
    targetId,
    targetVersion: integer(data.targetVersion, 1),
    placement: data.placement,
  };
}

export function encodeAreaCursor(cursor: AreaCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

function readCursor(value: unknown, state: AreaState): AreaCursor {
  if (
    typeof value !== "string" ||
    value.length > 512 ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  )
    throw new BadRequestException();
  try {
    const bytes = Buffer.from(value, "base64url");
    if (bytes.toString("base64url") !== value) throw new BadRequestException();
    const cursor = record(JSON.parse(bytes.toString("utf8")) as unknown, [
      "id",
      "position",
      "state",
    ]);
    if (cursor.state !== state) throw new BadRequestException();
    return {
      state,
      position: integer(cursor.position, 0),
      id: areaId(cursor.id),
    };
  } catch {
    throw new BadRequestException();
  }
}

export function readAreaQuery(query: unknown): AreaQuery {
  const data = record(query, ["state", "limit", "cursor"]);
  const state = data.state ?? "active";
  if (state !== "active" && state !== "archived" && state !== "all")
    throw new BadRequestException();
  const rawLimit = data.limit ?? "25";
  if (typeof rawLimit !== "string" || !/^\d{1,3}$/.test(rawLimit))
    throw new BadRequestException();
  const limit = integer(Number(rawLimit), 1);
  if (limit > 100) throw new BadRequestException();
  return {
    state,
    limit,
    ...(data.cursor === undefined
      ? {}
      : { after: readCursor(data.cursor, state) }),
  };
}
