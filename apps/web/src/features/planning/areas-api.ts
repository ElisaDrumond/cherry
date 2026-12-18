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

export async function deleteArea(area: Area): Promise<void> {
  const result = await request(
    `/areas/${encodeURIComponent(area.id)}`,
    "DELETE",
    { version: area.version },
  );
  if (!isRecord(result) || result.deleted !== true)
    throw new Error("Não foi possível confirmar a exclusão.");
}

export async function listActiveAreas(): Promise<AreaPage> {
  const items: Area[] = [];
  const seen = new Set<string>();
  let cursor: string | null = null;
  do {
    const page = await listAreas("active", cursor);
    for (const item of page.items) {
      if (seen.has(item.id)) throw new Error("A lista de áreas mudou.");
      seen.add(item.id);
      items.push(item);
    }
    if (page.nextCursor && page.nextCursor === cursor)
      throw new Error("A lista de áreas mudou.");
    cursor = page.nextCursor;
  } while (cursor);
  return { items, nextCursor: null };
}

export async function moveArea(
  area: Area,
  target: Area,
  placement: "before" | "after",
): Promise<void> {
  const result = await request("/areas/order", "PATCH", {
    id: area.id,
    version: area.version,
    targetId: target.id,
    targetVersion: target.version,
    placement,
  });
  if (!isRecord(result) || result.reordered !== true)
    throw new Error("Não foi possível confirmar a ordem.");
}
