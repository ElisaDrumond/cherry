import { Button } from "../../../shared/ui/Button";
import { ActionPlansSection } from "../action-plans/ActionPlansSection";
import { ProjectPriorityTag } from "./ProjectPriority";
import { ProjectMarker, ProjectState } from "./ProjectRow";
import { formatProjectPeriod, projectAreaName } from "./projects-api";
import type { ActionPlanDetail } from "../action-plans/action-plans-api";
import type { ProjectDetail } from "./projects-api";
import type { useProjects } from "./useProjects";

function ProjectSummary({ project }: { project: ProjectDetail }) {
  return (
    <div className="cherry-project-summary">
      {project.objective && (
        <p className="cherry-project-copy">{project.objective}</p>
      )}
      {project.description && (
        <p className="cherry-project-copy">{project.description}</p>
      )}
      <dl className="cherry-project-metadata">
        <div>
          <dt>Status</dt>
          <dd>
            <ProjectState project={project} />
          </dd>
        </div>
        <div>
          <dt>Área</dt>
          <dd>
            <ProjectMarker project={project} />
            {projectAreaName(project)}
          </dd>
        </div>
        <div>
          <dt>Período</dt>
          <dd className="cherry-date">
            {formatProjectPeriod(project.startDate, project.dueDate)}
          </dd>
        </div>
        {project.priority && (
          <div>
            <dt>Prioridade</dt>
            <dd>
              <ProjectPriorityTag value={project.priority} />
            </dd>
          </div>
        )}
      </dl>
      <p>
        {project.linkedPlans} {project.linkedPlans === 1 ? "plano" : "planos"}
      </p>
    </div>
  );
}

export function ProjectDetailView({
  state,
  timezone,
  busy,
  onSessionEnded,
  onNotice,
  onProjectStale,
  openPlan,
  setOpenPlan,
  planActionsSlot,
}: {
  state: ReturnType<typeof useProjects>;
  timezone: string;
  busy: boolean;
  onSessionEnded: () => void;
  onNotice: (message: string) => void;
  onProjectStale: () => void;
  openPlan: ActionPlanDetail | null;
  setOpenPlan: (plan: ActionPlanDetail | null) => void;
  planActionsSlot: HTMLElement | null;
}) {
  const detail = state.detail;
  return (
    <div className="cherry-stack" aria-busy={state.detailLoading}>
      {state.detailLoading && <p role="status">Carregando projeto…</p>}
      {state.detailError && (
        <div className="cherry-area-field">
          <p role="alert" className="cherry-muted">
            {state.detailError}
          </p>
          <Button variant="secondary" onClick={state.reload}>
            Tentar novamente
          </Button>
        </div>
      )}
      {detail && (
        <>
          {!openPlan && <ProjectSummary project={detail} />}
          <ActionPlansSection
            key={detail.id}
            project={detail}
            timezone={timezone}
            busy={busy}
            onSessionEnded={onSessionEnded}
            onNotice={onNotice}
            refreshProject={state.refreshDetail}
            onProjectStale={onProjectStale}
            openPlan={openPlan}
            setOpenPlan={setOpenPlan}
            actionsSlot={planActionsSlot}
          />
        </>
      )}
    </div>
  );
}
