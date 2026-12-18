import { request } from "../../shared/api/http.ts";

export type AreaState = "active" | "archived" | "all";

export type Area = {
  id: string;
  name: string;
  color: string | null;
  position: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
};

export type AreaPage = { items: Area[]; nextCursor: string | null };

export type AreaFields = {
  name: string;
  color: string | null;
  position: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function readArea(value: unknown): Area {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.name !== "string" ||
    (value.color !== null &&
      (typeof value.color !== "string" ||
        !/^#[\da-f]{6}$/i.test(value.color))) ||
    typeof value.position !== "number" ||
    !Number.isInteger(value.position) ||
    value.position < 0 ||
    (value.archivedAt !== null && !isDate(value.archivedAt)) ||
    !isDate(value.createdAt) ||
    !isDate(value.updatedAt) ||
    typeof value.version !== "number" ||
    !Number.isInteger(value.version) ||
    value.version < 1
  )
    throw new Error("Não foi possível ler os dados da área.");
  return {
    id: value.id,
    name: value.name,
    color: value.color?.toUpperCase() ?? null,
    position: value.position,
    archivedAt: value.archivedAt,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    version: value.version,
  };
}

export async function listAreas(
  state: AreaState,
  cursor: string | null,
): Promise<AreaPage> {
  const query = new URLSearchParams({ state });
  if (cursor) query.set("cursor", cursor);
  const data = await request(`/areas?${query}`);
  if (
    !isRecord(data) ||
    !Array.isArray(data.items) ||
    (data.nextCursor !== null && typeof data.nextCursor !== "string")
  )
    throw new Error("Não foi possível ler a lista de áreas.");
  return { items: data.items.map(readArea), nextCursor: data.nextCursor };
}

export async function createArea(fields: AreaFields): Promise<Area> {
  return readArea(await request("/areas", "POST", fields));
}

export async function updateArea(
  area: Area,
  fields: Partial<AreaFields> & { archived?: boolean },
): Promise<Area> {
  return readArea(
    await request(`/areas/${encodeURIComponent(area.id)}`, "PATCH", {
      ...fields,
      version: area.version,
    }),
  );
}
