import { PROJECT_STATUSES, STATUS_LABELS } from "./projects-api";
import type { ProjectFilter } from "./projects-api";
import type { useProjects } from "./useProjects";

export function ProjectsToolbar({ state, view, setView }: {
  state: ReturnType<typeof useProjects>;
  view: "cards" | "list";
  setView: (view: "cards" | "list") => void;
}) {
  return (
          <div className="cherry-project-toolbar">
            <div className="cherry-area-field">
              <label htmlFor="project-filter-area">Área</label>
              <select
                id="project-filter-area"
                className="cherry-input"
                value={state.area}
                disabled={state.pending}
                onChange={(event) => state.changeArea(event.target.value)}
              >
                <option value="all">Todas as áreas</option>
                <option value="none">Sem área</option>
                {state.areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                    {area.archivedAt ? " (arquivada)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="cherry-area-field">
              <label htmlFor="project-filter-status">Status</label>
              <select
                id="project-filter-status"
                className="cherry-input"
                value={state.status}
                disabled={state.pending}
                onChange={(event) =>
                  state.changeStatus(event.target.value as ProjectFilter)
                }
              >
                <option value="current">Não arquivados</option>
                <option value="all">Todos os projetos</option>
                {PROJECT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>
            <div
              className="cherry-project-view"
              role="group"
              aria-label="Visualização de projetos"
            >
              <button
                type="button"
                aria-pressed={view === "cards"}
                onClick={() => setView("cards")}
              >
                Cards
              </button>
              <button
                type="button"
                aria-pressed={view === "list"}
                onClick={() => setView("list")}
              >
                Lista
              </button>
            </div>
          </div>
  );
}
