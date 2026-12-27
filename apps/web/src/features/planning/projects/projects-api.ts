import { request } from "../../../shared/api/http.ts";
import { listAreas } from "../areas-api.ts";
import type { Area } from "../areas-api.ts";

export const PROJECT_STATUSES = [
  "PLANNED",
  "ACTIVE",
  "PAUSED",
  "COMPLETED",
  "ARCHIVED",
] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const OPEN_STATUSES = PROJECT_STATUSES.filter(
  (value) => value !== "ARCHIVED",
);

// What a form offers: archiving and restoring have their own dialogs.
export function statusChoices(
  current: ProjectStatus | undefined,
): readonly ProjectStatus[] {
  if (!current) return ["PLANNED", "ACTIVE"];
  return current === "ARCHIVED" ? ["ARCHIVED"] : OPEN_STATUSES;
}

export type ProjectFilter = ProjectStatus | "current" | "all";
export type ProjectPriority = "LOW" | "MEDIUM" | "HIGH";

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  PLANNED: "Planejado",
  ACTIVE: "Ativo",
  PAUSED: "Pausado",
  COMPLETED: "Concluído",
  ARCHIVED: "Arquivado",
};

export const PRIORITY_LABELS: Record<ProjectPriority, string> = {
  LOW: "Baixa",
  MEDIUM: "Média",
  HIGH: "Alta",
};

type ProjectArea = Pick<Area, "id" | "name" | "color" | "archivedAt">;

export type Project = {
  id: string;
  title: string;
  areaId: string | null;
  area: ProjectArea | null;
  objective: string | null;
  description: string | null;
  color: string | null;
  effectiveColor: string | null;
  priority: string | null;
  startDate: string | null;
  dueDate: string | null;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
  version: number;
};

export type ProjectDetail = Project & {
  futureSessions: number;
  linkedPlans: number;
};
export type ProjectPage = { items: Project[]; nextCursor: string | null };
export type ProjectFields = {
  title: string;
  areaId: string | null;
  objective: string | null;
  description: string | null;
  color: string | null;
  priority?: ProjectPriority | null;
  startDate: string | null;
  dueDate: string | null;
  status: ProjectStatus;
};

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function textOrNull(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function colorOrNull(value: unknown): value is string | null {
  return (
    value === null ||
    (typeof value === "string" && /^#[\da-f]{6}$/i.test(value))
  );
}

function dateOrNull(value: unknown): value is string | null {
  return (
    value === null ||
    (typeof value === "string" && /^\d{4}-\d{2}(?:-\d{2})?$/.test(value))
  );
}

function instant(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function isStatus(value: unknown): value is ProjectStatus {
  return PROJECT_STATUSES.some((status) => status === value);
}

export function isPriority(value: unknown): value is ProjectPriority {
  return value === "LOW" || value === "MEDIUM" || value === "HIGH";
}

function readProjectArea(value: unknown): ProjectArea | null {
  if (value === null) return null;
  if (
    !record(value) ||
    typeof value.id !== "string" ||
    typeof value.name !== "string" ||
    !colorOrNull(value.color) ||
    (value.archivedAt !== null && !instant(value.archivedAt))
  )
    throw new Error("Não foi possível ler a área do projeto.");
  return {
    id: value.id,
    name: value.name,
    color: value.color,
    archivedAt: value.archivedAt,
  };
}

function readProject(value: unknown): Project {
  if (
    !record(value) ||
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    !textOrNull(value.areaId) ||
    !textOrNull(value.objective) ||
    !textOrNull(value.description) ||
    !colorOrNull(value.color) ||
    !colorOrNull(value.effectiveColor) ||
    !textOrNull(value.priority) ||
    !dateOrNull(value.startDate) ||
    !dateOrNull(value.dueDate) ||
    !isStatus(value.status) ||
    !instant(value.createdAt) ||
    !instant(value.updatedAt) ||
    typeof value.version !== "number" ||
    !Number.isInteger(value.version) ||
    value.version < 1
  )
    throw new Error("Não foi possível ler o projeto.");
  return {
    id: value.id,
    title: value.title,
    areaId: value.areaId,
    area: readProjectArea(value.area),
    objective: value.objective,
    description: value.description,
    color: value.color,
    effectiveColor: value.effectiveColor,
    priority: value.priority,
    startDate: value.startDate,
    dueDate: value.dueDate,
    status: value.status,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    version: value.version,
  };
}

export async function listProjects(
  status: ProjectFilter,
  area: string,
  cursor: string | null,
): Promise<ProjectPage> {
  const query = new URLSearchParams({ status, area });
  if (cursor) query.set("cursor", cursor);
  return readPage(query);
}

async function readPage(query: URLSearchParams): Promise<ProjectPage> {
  const value = await request(`/projects?${query}`);
  if (
    !record(value) ||
    !Array.isArray(value.items) ||
    !textOrNull(value.nextCursor)
  )
    throw new Error("Não foi possível ler a lista de projetos.");
  return { items: value.items.map(readProject), nextCursor: value.nextCursor };
}

export async function listAllProjects(
  status: ProjectFilter,
): Promise<Project[]> {
  // A project that moves between pages while reading must not appear twice.
  const result = new Map<string, Project>();
  let cursor: string | null = null;
  do {
    const query = new URLSearchParams({ status, area: "all", limit: "100" });
    if (cursor) query.set("cursor", cursor);
    const page = await readPage(query);
    for (const item of page.items) result.set(item.id, item);
    if (page.nextCursor && page.nextCursor === cursor)
      throw new Error("A lista de projetos mudou.");
    cursor = page.nextCursor;
  } while (cursor);
  return [...result.values()];
}

export async function getProject(id: string): Promise<ProjectDetail> {
  const value = await request(`/projects/${encodeURIComponent(id)}`);
  if (
    !record(value) ||
    typeof value.futureSessions !== "number" ||
    !Number.isInteger(value.futureSessions) ||
    value.futureSessions < 0 ||
    typeof value.linkedPlans !== "number" ||
    !Number.isInteger(value.linkedPlans) ||
    value.linkedPlans < 0
  )
    throw new Error("Não foi possível ler o detalhe do projeto.");
  return {
    ...readProject(value),
    futureSessions: value.futureSessions,
    linkedPlans: value.linkedPlans,
  };
}

export async function createProject(fields: ProjectFields) {
  return readProject(await request("/projects", "POST", fields));
}

export async function updateProject(
  project: Project,
  fields: Partial<ProjectFields> & { expectedFutureSessions?: number },
) {
  return readProject(
    await request(`/projects/${encodeURIComponent(project.id)}`, "PATCH", {
      ...fields,
      version: project.version,
    }),
  );
}

export async function listProjectAreas(): Promise<Area[]> {
  const result: Area[] = [];
  const seen = new Set<string>();
  let cursor: string | null = null;
  do {
    const page = await listAreas("all", cursor);
    for (const item of page.items) {
      if (seen.has(item.id)) throw new Error("A lista de áreas mudou.");
      seen.add(item.id);
      result.push(item);
    }
    if (page.nextCursor && page.nextCursor === cursor)
      throw new Error("A lista de áreas mudou.");
    cursor = page.nextCursor;
  } while (cursor);
  return result;
}

export function formatProjectDate(value: string | null) {
  if (!value) return "Não definido";
  const date = new Date(
    `${value.length === 7 ? `${value}-01` : value}T00:00:00Z`,
  );
  return new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    ...(value.length === 7 ? {} : { day: "numeric" }),
    timeZone: "UTC",
  }).format(date);
}

export function projectAreaName({ area }: Project) {
  if (!area) return "Sem área";
  return area.archivedAt ? `${area.name} (arquivada)` : area.name;
}

export function formatShortDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  const name = new Intl.DateTimeFormat("pt-BR", {
    month: "short",
    timeZone: "UTC",
  })
    .format(new Date(Date.UTC(2000, (month ?? 1) - 1)))
    .replace(".", "");
  return `${day ? `${day} ` : ""}${name} ${year}`;
}

export function formatProjectPeriod(start: string | null, due: string | null) {
  if (start && due)
    return start === due
      ? formatShortDate(start)
      : `${formatShortDate(start)} – ${formatShortDate(due)}`;
  if (start) return `a partir de ${formatShortDate(start)}`;
  return due ? `até ${formatShortDate(due)}` : "Sem período previsto";
}

export async function deleteProject(project: Project, confirmation: string) {
  await request(`/projects/${encodeURIComponent(project.id)}`, "DELETE", {
    version: project.version,
    confirmation,
  });
}
