import { Button } from "../../../shared/ui/Button";
import { ProjectCard } from "./ProjectCard";
import type { Project } from "./projects-api";
import type { useProjects } from "./useProjects";

export function ProjectsList({ state, view, disabled, selectProject, actions }: {
  state: ReturnType<typeof useProjects>;
  view: "cards" | "list";
  disabled: boolean;
  selectProject: (id: string) => void;
  actions: (project: Project) => React.ReactNode;
}) {
  return (
    <>
          <div aria-busy={state.loading}>
            {state.loading && <p role="status">Carregando projetos…</p>}
            {state.loadError && (
              <div className="cherry-area-field">
                <p role="alert" className="cherry-muted">
                  {state.loadError}
                </p>
                <Button variant="secondary" onClick={state.reload}>
                  Tentar novamente
                </Button>
              </div>
            )}
            {state.page?.items.length === 0 && (
              <p className="cherry-muted">Nenhum projeto por aqui ainda.</p>
            )}
            <div className="cherry-project-grid" data-view={view}>
              {state.page?.items.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  onOpen={() => selectProject(project.id)}
                  actions={actions(project)}
                />
              ))}
            </div>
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
