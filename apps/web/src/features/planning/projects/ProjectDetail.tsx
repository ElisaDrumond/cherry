import { Button } from "../../../shared/ui/Button";
import { ActionPlansSection } from "../action-plans/ActionPlansSection";
import { ProjectMetadata, ProjectStatusLabel } from "./ProjectCard";
import type { ActionPlanDetail } from "../action-plans/action-plans-api";
import type { Project } from "./projects-api";
import type { useProjects } from "./useProjects";

export function ProjectDetailView({
  state,
  timezone,
  busy,
  onSessionEnded,
  onNotice,
  onProjectStale,
  openPlan,
  setOpenPlan,
  actions,
}: {
  state: ReturnType<typeof useProjects>;
  timezone: string;
  busy: boolean;
  onSessionEnded: () => void;
  onNotice: (message: string) => void;
  onProjectStale: () => void;
  openPlan: ActionPlanDetail | null;
  setOpenPlan: (plan: ActionPlanDetail | null) => void;
  actions: (project: Project) => React.ReactNode;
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
          {!openPlan && (
            <>
              <div className="cherry-project-detail">
                <div className="cherry-project-card-header">
                  <div className="cherry-project-name">
                    <span
                      aria-hidden="true"
                      className="cherry-area-marker"
                      style={{
                        backgroundColor: detail.effectiveColor ?? undefined,
                      }}
                    />
                    <ProjectStatusLabel project={detail} />
                  </div>
                  {actions(detail)}
                </div>
                <ProjectMetadata project={detail} />
                <p className="cherry-muted cherry-project-plan-count">
                  {detail.linkedPlans}{" "}
                  {detail.linkedPlans === 1
                    ? "plano de ação vinculado"
                    : "planos de ação vinculados"}
                </p>
              </div>
              {detail.objective && (
                <div className="cherry-project-detail">
                  <h2 className="cherry-subheading">Objetivo</h2>
                  <p className="cherry-project-copy">{detail.objective}</p>
                </div>
              )}
              {detail.description && (
                <div className="cherry-project-detail">
                  <h2 className="cherry-subheading">Descrição</h2>
                  <p className="cherry-project-copy">{detail.description}</p>
                </div>
              )}
            </>
          )}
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
          />
        </>
      )}
    </div>
  );
}
