import { PlanningActionsMenu } from "../PlanningActionsMenu";
import type { Project } from "./projects-api";

export function ProjectActionsMenu({
  project,
  ...props
}: {
  project: Project;
  disabled: boolean;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  return <PlanningActionsMenu record={project} prefix="project" {...props} />;
}
