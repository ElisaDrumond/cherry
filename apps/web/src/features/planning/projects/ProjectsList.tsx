import { Button } from "../../../shared/ui/Button";
import { LoadState } from "../../../shared/ui/LoadState";
import { ProjectCard } from "./ProjectCard";
import { ProjectRow } from "./ProjectRow";
import { PROJECT_STATUSES } from "./projects-api";
import type { Project, ProjectStatus } from "./projects-api";
import type { useProjects } from "./useProjects";

export function ProjectsList({
  state,
  view,
  disabled,
  selectProject,
  actions,
}: {
  state: ReturnType<typeof useProjects>;
  view: "cards" | "list";
  disabled: boolean;
  selectProject: (id: string) => void;
  actions: (project: Project) => React.ReactNode;
}) {
  const labels: Record<ProjectStatus, string> = {
    ACTIVE: "Em andamento",
    PLANNED: "Planejados",
    PAUSED: "Pausados",
    COMPLETED: "Concluídos",
    ARCHIVED: "Arquivados",
  };
  const Item = view === "list" ? ProjectRow : ProjectCard;
  const items = state.page?.items ?? [];
  const unfiltered =
    state.area === "all" && ["current", "all"].includes(state.status);
  const order = [
    "ACTIVE",
    ...PROJECT_STATUSES.filter((status) => status !== "ACTIVE"),
  ] as ProjectStatus[];
  return (
    <>
      <div aria-busy={state.loading}>
        <LoadState
          loading={state.loading && !state.page}
          error={state.loadError}
          loadingLabel="Carregando projetos…"
          onRetry={state.reload}
        />
        {state.page?.items.length === 0 &&
          (unfiltered ? (
            <div className="cherry-blank">
              <h2 className="cherry-subheading">
                Comece pelo que você quer realizar
              </h2>
              <p>
                Nenhum projeto por aqui ainda. Crie o primeiro e divida-o em
                planos e tarefas quando fizer sentido.
              </p>
            </div>
          ) : (
            <p className="cherry-muted">
              Nenhum projeto com esses filtros. Mude a área ou o status para ver
              outros.
            </p>
          ))}
        {order.map((status) => {
          const group = items.filter((project) => project.status === status);
          if (!group.length) return null;
          return (
            <section
              key={status}
              className="cherry-project-group"
              aria-label={labels[status]}
            >
              <h2 className="cherry-project-group-title">{labels[status]}</h2>
              <ul
                className={
                  view === "list"
                    ? "cherry-project-rows"
                    : "cherry-project-grid"
                }
              >
                {group.map((project) => (
                  <Item
                    key={project.id}
                    project={project}
                    onOpen={() => selectProject(project.id)}
                    actions={actions(project)}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {(state.hasPrevious || state.page?.nextCursor) && (
        <div className="cherry-area-actions">
          <Button
            variant="secondary"
            disabled={disabled || !state.hasPrevious}
            onClick={state.previous}
          >
            Anterior
          </Button>
          <Button
            variant="secondary"
            disabled={disabled || !state.page?.nextCursor}
            onClick={state.next}
          >
            Próxima
          </Button>
        </div>
      )}
    </>
  );
}
