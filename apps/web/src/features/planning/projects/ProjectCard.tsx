import { ProjectPriorityTag } from "./ProjectPriority";
import { formatProjectDate, STATUS_LABELS } from "./projects-api";
import type { Project } from "./projects-api";

export function ProjectMetadata({ project }: { project: Project }) {
  return (
    <dl className="cherry-project-metadata">
      <div>
        <dt>Área</dt>
        <dd>
          {project.area?.name ?? "Sem área"}
          {project.area?.archivedAt ? " (arquivada)" : ""}
        </dd>
      </div>
      <div>
        <dt>Início previsto</dt>
        <dd>{formatProjectDate(project.startDate)}</dd>
      </div>
      <div>
        <dt>Término previsto</dt>
        <dd>{formatProjectDate(project.dueDate)}</dd>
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
  );
}

export function ProjectStatusLabel({ project }: { project: Project }) {
  return (
    <span className="cherry-project-status" data-status={project.status}>
      {STATUS_LABELS[project.status]}
    </span>
  );
}

export function ProjectCard({
  project,
  onOpen,
  actions,
}: {
  project: Project;
  onOpen: () => void;
  actions: React.ReactNode;
}) {
  return (
    <article className="cherry-project-card">
      <div className="cherry-project-card-header">
        <h2 className="cherry-project-name">
          <span
            aria-hidden="true"
            className="cherry-area-marker"
            style={{ backgroundColor: project.effectiveColor ?? undefined }}
          />
          <button
            id={`project-open-${project.id}`}
            type="button"
            aria-label={`Ver projeto ${project.title}`}
            onClick={onOpen}
          >
            {project.title}
          </button>
        </h2>
        <ProjectStatusLabel project={project} />
        {actions}
      </div>
      {project.objective && (
        <p className="cherry-project-objective">{project.objective}</p>
      )}
      <div className="cherry-project-card-summary">
        <p className="cherry-muted">
          {project.area?.name ?? "Sem área"}
          {project.area?.archivedAt ? " (arquivada)" : ""}
        </p>
        {project.priority && <ProjectPriorityTag value={project.priority} />}
      </div>
      <p className="cherry-project-card-period">
        {project.startDate || project.dueDate
          ? `${formatProjectDate(project.startDate)} — ${formatProjectDate(project.dueDate)}`
          : "Sem período previsto"}
      </p>
    </article>
  );
}
