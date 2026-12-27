import type { ReactNode } from "react";
import { StatusGlyph } from "../../../shared/ui/StatusGlyph";
import { PROJECT_TONES } from "../status-tone";
import { ProjectPriorityTag } from "./ProjectPriority";
import {
  formatProjectPeriod,
  projectAreaName,
  STATUS_LABELS,
} from "./projects-api";
import type { Project } from "./projects-api";

export function ProjectState({
  project,
}: {
  project: Pick<Project, "status">;
}) {
  const tone = PROJECT_TONES[project.status];
  return (
    <span className="cherry-state" data-tone={tone}>
      <StatusGlyph tone={tone} />
      {STATUS_LABELS[project.status]}
    </span>
  );
}

export function ProjectMarker({ project }: { project: Project }) {
  return (
    <span
      aria-hidden="true"
      className="cherry-area-marker"
      style={{ backgroundColor: project.effectiveColor ?? undefined }}
    />
  );
}

export function ProjectOpenButton({
  project,
  onOpen,
}: {
  project: Project;
  onOpen: () => void;
}) {
  return (
    <button
      id={`project-open-${project.id}`}
      type="button"
      className="cherry-project-open"
      aria-label={`Ver projeto ${project.title}`}
      onClick={onOpen}
    >
      {project.title}
    </button>
  );
}

export function ProjectRow({
  project,
  onOpen,
  actions,
}: {
  project: Project;
  onOpen: () => void;
  actions: ReactNode;
}) {
  return (
    <li className="cherry-project-row">
      <ProjectMarker project={project} />
      <div className="cherry-project-row-main">
        <ProjectOpenButton project={project} onOpen={onOpen} />
        {project.objective && (
          <p className="cherry-project-objective">{project.objective}</p>
        )}
      </div>
      <div className="cherry-project-row-facts">
        <span className="cherry-project-row-area">
          {projectAreaName(project)}
        </span>
        <ProjectState project={project} />
        <span className="cherry-date">
          {formatProjectPeriod(project.startDate, project.dueDate)}
        </span>
        <span className="cherry-project-row-priority">
          {project.priority && <ProjectPriorityTag value={project.priority} />}
        </span>
      </div>
      {actions}
    </li>
  );
}
