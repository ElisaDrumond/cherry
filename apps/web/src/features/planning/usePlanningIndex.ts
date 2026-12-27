import { useCallback, useEffect, useState } from "react";
import { AuthError } from "../../shared/api/http";
import type { Area } from "./areas-api";
import { listAllProjects, listProjectAreas } from "./projects/projects-api";
import type { Project } from "./projects/projects-api";

export type PlanningIndex = {
  projects: Project[];
  areas: Area[];
  loading: boolean;
  error: string;
  reload: () => void;
};

// Every current project and area, for navigation; panels keep their own lists.
export function usePlanningIndex(onSessionEnded: () => void): PlanningIndex {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    revision: number;
    projects: Project[];
    areas: Area[];
    error: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([listAllProjects("current"), listProjectAreas()])
      .then(([projects, areas]) => {
        if (active) setResult({ revision, projects, areas, error: "" });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof AuthError && error.status === 401) {
          onSessionEnded();
          return;
        }
        setResult({
          revision,
          projects: [],
          areas: [],
          error: "Não foi possível carregar seus projetos.",
        });
      });
    return () => {
      active = false;
    };
  }, [revision, onSessionEnded]);

  const reload = useCallback(() => setRevision((value) => value + 1), []);

  // The previous items stay visible while a newer revision loads.
  return {
    projects: result?.projects ?? [],
    areas: result?.areas ?? [],
    loading: result?.revision !== revision,
    error: result?.error ?? "",
    reload,
  };
}
