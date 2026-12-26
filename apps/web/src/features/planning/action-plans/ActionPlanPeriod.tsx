import { formatProjectDate } from "../projects/projects-api";
import type { ActionPlan } from "./action-plans-api";

export function Period({ plan }: { plan: ActionPlan }) {
  return (
    <span>
      {!plan.startDate && !plan.dueDate
        ? "Sem período previsto"
        : `${plan.startDate ? formatProjectDate(plan.startDate) : "Sem início previsto"} · ${plan.dueDate ? formatProjectDate(plan.dueDate) : "Sem término previsto"}`}
    </span>
  );
}
