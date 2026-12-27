import type { ReactNode } from "react";
import { ProjectPriorityTag } from "./ProjectPriority";
import { ProjectMarker, ProjectOpenButton, ProjectState } from "./ProjectRow";
import { formatProjectPeriod, projectAreaName } from "./projects-api";
import type { Project } from "./projects-api";

export function ProjectCard({
  project,
  onOpen,
  actions,
}: {
  project: Project;
  onOpen: () => void;
  actions: ReactNode;
}) {
  return (
    <li className="cherry-project-card">
      <div className="cherry-project-card-title">
        <ProjectMarker project={project} />
        <ProjectOpenButton project={project} onOpen={onOpen} />
      </div>
      <p className="cherry-project-objective">{project.objective}</p>
      <div className="cherry-project-card-line">
        <span>{projectAreaName(project)}</span>
        {project.priority && <ProjectPriorityTag value={project.priority} />}
      </div>
      <div className="cherry-project-card-line">
        <span className="cherry-date">
          {formatProjectPeriod(project.startDate, project.dueDate)}
        </span>
        <ProjectState project={project} />
      </div>
      {actions}
    </li>
  );
}
