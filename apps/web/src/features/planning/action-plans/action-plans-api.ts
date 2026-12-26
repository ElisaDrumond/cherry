import { request } from "../../../shared/api/http.ts";
import { PROJECT_STATUSES } from "../projects/projects-api.ts";
import type { ProjectFilter, ProjectStatus } from "../projects/projects-api.ts";

export type ActionPlan = {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  startDate: string | null;
  dueDate: string | null;
  status: ProjectStatus;
  position: number;
  version: number;
  createdAt: string;
  updatedAt: string;
};
export type ActionPlanDetail = ActionPlan & { futureSessions: number };
export type ActionPlanPage = { items: ActionPlan[]; nextCursor: string | null };
export type ActionPlanFields = Pick<
  ActionPlan,
  "title" | "description" | "startDate" | "dueDate" | "status"
>;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function integer(value: unknown, min = 0): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= 2147483647
  );
}
function instant(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
function civil(value: unknown): value is string | null {
  if (value === null) return true;
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}(?:-\d{2})?$/.test(value) ||
    value.startsWith("0000")
  )
    return false;
  const day = value.length === 7 ? `${value}-01` : value;
  const date = new Date(`${day}T00:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day
  );
}
function readPlan(value: unknown, projectId: string): ActionPlan {
  if (
    !record(value) ||
    typeof value.id !== "string" ||
    value.projectId !== projectId ||
    typeof value.title !== "string" ||
    (value.description !== null && typeof value.description !== "string") ||
    !civil(value.startDate) ||
    !civil(value.dueDate) ||
    !PROJECT_STATUSES.some((status) => status === value.status) ||
    !integer(value.position) ||
    !integer(value.version, 1) ||
    !instant(value.createdAt) ||
    !instant(value.updatedAt)
  )
    throw new Error("Não foi possível ler o plano de ação.");
  const status = PROJECT_STATUSES.find((status) => status === value.status);
  if (!status) throw new Error("Status de plano inválido.");
  return {
    id: value.id,
    projectId,
    title: value.title,
    description: value.description,
    startDate: value.startDate,
    dueDate: value.dueDate,
    status,
    position: value.position,
    version: value.version,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}
export async function listActionPlans(
  projectId: string,
  status: ProjectFilter,
  cursor: string | null,
): Promise<ActionPlanPage> {
  const query = new URLSearchParams({ status });
  if (cursor) query.set("cursor", cursor);
  const value = await request(
    `/projects/${encodeURIComponent(projectId)}/plans?${query}`,
  );
  if (
    !record(value) ||
    !Array.isArray(value.items) ||
    (value.nextCursor !== null &&
      (typeof value.nextCursor !== "string" ||
        !value.nextCursor ||
        value.nextCursor === cursor))
  )
    throw new Error("Não foi possível ler a lista de planos.");
  const items = value.items.map((item: unknown) => readPlan(item, projectId));
  if (new Set(items.map((item) => item.id)).size !== items.length)
    throw new Error("A lista de planos mudou. Atualize.");
  return { items, nextCursor: value.nextCursor };
}
export async function getActionPlan(
  projectId: string,
  id: string,
): Promise<ActionPlanDetail> {
  const value = await request(`/plans/${encodeURIComponent(id)}`);
  if (!record(value) || !integer(value.futureSessions))
    throw new Error("Não foi possível consultar o impacto do plano.");
  const plan = readPlan(value, projectId);
  if (plan.id !== id) throw new Error("Plano de ação inesperado.");
  return { ...plan, futureSessions: value.futureSessions };
}
export async function createActionPlan(
  projectId: string,
  fields: ActionPlanFields,
): Promise<ActionPlan> {
  return readPlan(
    await request(
      `/projects/${encodeURIComponent(projectId)}/plans`,
      "POST",
      fields,
    ),
    projectId,
  );
}
export async function updateActionPlan(
  plan: ActionPlan,
  fields: Partial<ActionPlanFields> & { expectedFutureSessions?: number },
): Promise<ActionPlan> {
  const result = readPlan(
    await request(`/plans/${encodeURIComponent(plan.id)}`, "PATCH", {
      ...fields,
      version: plan.version,
    }),
    plan.projectId,
  );
  if (result.id !== plan.id) throw new Error("Plano de ação inesperado.");
  return result;
}
export async function moveActionPlan(
  plan: ActionPlan,
  target: ActionPlan,
  placement: "before" | "after",
) {
  if (plan.projectId !== target.projectId || plan.id === target.id)
    throw new Error("Escolha outro plano deste projeto.");
  const value = await request(
    `/projects/${encodeURIComponent(plan.projectId)}/plans/order`,
    "PATCH",
    {
      id: plan.id,
      version: plan.version,
      targetId: target.id,
      targetVersion: target.version,
      placement,
    },
  );
  if (!record(value) || value.reordered !== true)
    throw new Error("Não foi possível confirmar a ordem dos planos.");
}

export async function deleteActionPlan(plan: ActionPlan) {
  const value = await request(
    `/plans/${encodeURIComponent(plan.id)}?version=${plan.version}`,
    "DELETE",
  );
  if (!record(value) || value.deleted !== true)
    throw new Error("Não foi possível confirmar a exclusão.");
}
