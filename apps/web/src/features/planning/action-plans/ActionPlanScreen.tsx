import type { ReactNode } from "react";
import { STATUS_LABELS } from "../projects/projects-api";
import { Period } from "./ActionPlanPeriod";
import type { ActionPlanDetail } from "./action-plans-api";

export function ActionPlanScreen({
  plan,
  actions,
  children,
}: {
  plan: ActionPlanDetail;
  actions: ReactNode;
  children?: ReactNode;
}) {
  return (
    <>
      <div className="cherry-project-detail" id="action-plan-detail">
        <div className="cherry-project-card-header">
          <span className="cherry-project-status" data-status={plan.status}>
            {STATUS_LABELS[plan.status]}
          </span>
          {actions}
        </div>
        <p className="cherry-muted">
          <Period plan={plan} />
        </p>
        {plan.description && (
          <p className="cherry-project-copy">{plan.description}</p>
        )}
      </div>
      {children}
    </>
  );
}
