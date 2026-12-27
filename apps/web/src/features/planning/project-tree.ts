import type { Area } from "./areas-api.ts";
import type { Project } from "./projects/projects-api.ts";

export type ProjectGroup = {
  id: string;
  name: string;
  color: string | null;
  projects: Project[];
};

export function groupActiveProjects(
  projects: Project[],
  areas: Area[],
): ProjectGroup[] {
  const active = projects.filter((project) => project.status === "ACTIVE");
  const groups: ProjectGroup[] = [];
  for (const area of areas) {
    const items = active.filter((project) => project.areaId === area.id);
    if (!area.archivedAt || items.length)
      groups.push({
        id: area.id,
        name: area.name,
        color: area.color,
        projects: items,
      });
  }
  const unassigned = active.filter((project) => project.areaId === null);
  if (unassigned.length)
    groups.push({
      id: "none",
      name: "Sem área",
      color: null,
      projects: unassigned,
    });
  return groups;
}
