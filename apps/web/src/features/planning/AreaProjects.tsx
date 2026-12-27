import type { Area } from "./areas-api";
import type { Project } from "./projects/projects-api";

const SHOWN = 3;

// The first current projects of an area, each one a shortcut to its page.
export function AreaProjects({
  area,
  projects,
  onOpenProject,
  onShowAll,
}: {
  area: Area;
  projects: Project[];
  onOpenProject: (id: string) => void;
  onShowAll: () => void;
}) {
  if (projects.length === 0) return null;
  const hidden = projects.length - SHOWN;
  return (
    <ul
      className="cherry-area-projects"
      aria-label={`Projetos de ${area.name}`}
    >
      {projects.slice(0, SHOWN).map((project) => (
        <li key={project.id}>
          <button type="button" onClick={() => onOpenProject(project.id)}>
            {project.title}
          </button>
        </li>
      ))}
      {hidden > 0 && (
        <li>
          <button
            type="button"
            aria-label={`e mais ${hidden} ${hidden === 1 ? "projeto" : "projetos"} em ${area.name}`}
            onClick={onShowAll}
          >
            e mais {hidden}
          </button>
        </li>
      )}
    </ul>
  );
}
