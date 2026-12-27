import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { ProjectState } from "../projects/ProjectRow";
import { formatProjectPeriod } from "../projects/projects-api";
import type { ActionPlanDetail } from "./action-plans-api";

export function ActionPlanScreen({
  plan,
  actions,
  actionsSlot,
  children,
}: {
  plan: ActionPlanDetail;
  actions: ReactNode;
  /** Place beside the title, which belongs to the project panel. */
  actionsSlot: HTMLElement | null;
  children?: ReactNode;
}) {
  return (
    <>
      {actionsSlot && createPortal(actions, actionsSlot)}
      <div className="cherry-project-summary" id="action-plan-detail">
        {plan.description && (
          <p className="cherry-project-copy">{plan.description}</p>
        )}
        <dl className="cherry-project-metadata">
          <div>
            <dt>Status</dt>
            <dd>
              <ProjectState project={plan} />
            </dd>
          </div>
          <div>
            <dt>Período</dt>
            <dd className="cherry-date">
              {formatProjectPeriod(plan.startDate, plan.dueDate)}
            </dd>
          </div>
        </dl>
      </div>
      {children}
    </>
  );
}
