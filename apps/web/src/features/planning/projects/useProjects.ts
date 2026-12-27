import { useCallback, useEffect, useRef, useState } from "react";
import { AuthError } from "../../../shared/api/http";
import type { Area } from "../areas-api";
import { resolveConflict } from "../edit-conflict";
import type { SaveResult } from "../edit-conflict";
import {
  createProject,
  deleteProject,
  getProject,
  listProjectAreas,
  listProjects,
  updateProject,
} from "./projects-api";
import type {
  Project,
  ProjectDetail,
  ProjectFields,
  ProjectFilter,
  ProjectPage,
} from "./projects-api";

type ListResult = {
  key: string;
  page: ProjectPage | null;
  areas: Area[];
  error: string;
};

type DetailResult = {
  key: string;
  detail: ProjectDetail | null;
  error: string;
};

export function useProjects(
  selectedId: string | null,
  onSessionEnded: () => void,
  onNotice: (message: string) => void,
  onChanged: () => void,
  initialArea = "all",
) {
  const [status, setStatus] = useState<ProjectFilter>("current");
  const [area, setArea] = useState(initialArea);
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [revision, setRevision] = useState(0);
  const [list, setList] = useState<ListResult | null>(null);
  const [detail, setDetail] = useState<DetailResult | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  // The confirmation on screen was reviewed on data that has changed since.
  const [stale, setStale] = useState(false);
  const [shownId, setShownId] = useState(selectedId);
  const locked = useRef(false);
  // Opening or leaving a project reads fresh data.
  if (shownId !== selectedId) {
    setShownId(selectedId);
    setError("");
    setRevision((value) => value + 1);
  }
  const mounted = useRef(false);
  const cursor = cursors.at(-1) ?? null;
  const key = JSON.stringify([status, area, cursor, revision]);
  const detailKey = JSON.stringify([selectedId, revision]);
  const current = list?.key === key ? list : null;
  const currentDetail = detail?.key === detailKey ? detail : null;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([listProjects(status, area, cursor), listProjectAreas()])
      .then(([page, areas]) => {
        if (active) setList({ key, page, areas, error: "" });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof AuthError && error.status === 401) {
          onSessionEnded();
          return;
        }
        setList({
          key,
          page: null,
          areas: [],
          error: "Não foi possível carregar os projetos. Tente novamente.",
        });
      });
    return () => {
      active = false;
    };
  }, [status, area, cursor, key, onSessionEnded]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    getProject(selectedId)
      .then((project) => {
        if (active) setDetail({ key: detailKey, detail: project, error: "" });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof AuthError && error.status === 401) {
          onSessionEnded();
          return;
        }
        setDetail({
          key: detailKey,
          detail: null,
          error: "Não foi possível carregar este projeto.",
        });
      });
    return () => {
      active = false;
    };
  }, [selectedId, detailKey, onSessionEnded]);

  function reload() {
    setCursors([null]);
    setRevision((value) => value + 1);
  }

  // `recover` answers for a refused change that needs no error message.
  async function mutate(
    action: () => Promise<unknown>,
    notice: string,
    recover?: (error: unknown) => Promise<boolean>,
  ) {
    if (locked.current) return false;
    locked.current = true;
    setPending(true);
    setError("");
    setStale(false);
    onNotice("");
    try {
      await action();
      onChanged();
      if (!mounted.current) return false;
      onNotice(notice);
      reload();
      return true;
    } catch (error) {
      const recovered = recover ? await recover(error) : false;
      if (!mounted.current) return false;
      if (recovered) {
        reload();
        return false;
      }
      setStale(error instanceof AuthError && error.status === 409);
      if (error instanceof AuthError && error.status === 401) {
        onSessionEnded();
      } else if (error instanceof AuthError && error.status === 400) {
        setError("Revise os campos e o período previsto do projeto.");
      } else if (
        error instanceof AuthError &&
        (error.status === 404 || error.status === 409)
      ) {
        setError(
          "O projeto, a área ou o impacto de sessões mudou. Feche e atualize antes de tentar novamente.",
        );
        reload();
      } else {
        setError(
          "Não foi possível confirmar a alteração. Atualize e tente novamente.",
        );
        reload();
      }
      return false;
    } finally {
      locked.current = false;
      if (mounted.current) setPending(false);
    }
  }

  const clearError = useCallback(() => setError(""), []);

  return {
    status,
    area,
    page: current?.page ?? null,
    areas: current?.areas ?? list?.areas ?? [],
    loadError: current?.error ?? "",
    loading: current === null,
    detail: currentDetail?.detail ?? null,
    detailLoading: selectedId !== null && currentDetail === null,
    detailError: currentDetail?.error ?? "",
    pending,
    error,
    stale,
    clearError,
    reload,
    refreshDetail: async () => {
      if (!selectedId) return null;
      const project = await getProject(selectedId);
      // Another project or revision may have loaded while this one was pending.
      if (mounted.current)
        setDetail((loaded) =>
          loaded?.key === detailKey
            ? { key: detailKey, detail: project, error: "" }
            : loaded,
        );
      return project;
    },
    loadForAction: async (id: string) => {
      if (locked.current) return null;
      locked.current = true;
      setPending(true);
      setError("");
      try {
        const project = await getProject(id);
        if (!mounted.current) return null;
        setStale(false);
        return project;
      } catch (error) {
        if (!mounted.current) return null;
        if (error instanceof AuthError && error.status === 401)
          onSessionEnded();
        else setError("Não foi possível carregar este projeto.");
        return null;
      } finally {
        locked.current = false;
        if (mounted.current) setPending(false);
      }
    },
    changeStatus: (value: ProjectFilter) => {
      setStatus(value);
      setCursors([null]);
    },
    changeArea: (value: string) => {
      setArea(value);
      setCursors([null]);
    },
    hasPrevious: cursors.length > 1,
    previous: () => setCursors((history) => history.slice(0, -1)),
    next: () => {
      const next = current?.page?.nextCursor;
      if (next) setCursors((history) => [...history, next]);
    },
    save: async (
      fields: ProjectFields,
      project?: Project,
    ): Promise<SaveResult<ProjectDetail>> => {
      if (!project)
        return (await mutate(() => createProject(fields), "Projeto criado."))
          ? { kind: "saved" }
          : { kind: "failed" };
      let refused: SaveResult<ProjectDetail> = { kind: "failed" };
      const saved = await mutate(
        () => updateProject(project, fields),
        "Projeto atualizado.",
        async (error) => {
          refused = await resolveConflict(error, project, () =>
            getProject(project.id),
          );
          return refused.kind !== "failed";
        },
      );
      return saved ? { kind: "saved" } : refused;
    },
    remove: (project: Project, confirmation: string) =>
      mutate(() => deleteProject(project, confirmation), "Projeto excluído."),
    transition: (
      project: Project,
      fields: Partial<ProjectFields> & { expectedFutureSessions?: number },
    ) =>
      mutate(
        () => updateProject(project, fields),
        fields.status === "ARCHIVED"
          ? "Projeto arquivado."
          : "Projeto restaurado.",
      ),
  };
}
