import { useCallback, useEffect, useRef, useState } from "react";
import { AuthError } from "../../shared/api/http";
import {
  createArea,
  deleteArea,
  listActiveAreas,
  listAreas,
  moveArea,
  updateArea,
} from "./areas-api";
import type { Area, AreaFields, AreaPage, AreaState } from "./areas-api";

type LoadResult = {
  key: string;
  page: AreaPage | null;
  error: string;
};

export function useAreas(
  onSessionEnded: () => void,
  onNotice: (message: string) => void,
  onChanged: () => void,
) {
  const [filter, setFilter] = useState<AreaState>("active");
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<LoadResult | null>(null);
  const [pending, setPending] = useState(false);
  const [mutationError, setMutationError] = useState("");
  const actionLock = useRef(false);
  const mounted = useRef(false);
  const cursor = cursors.at(-1) ?? null;
  const key = JSON.stringify([filter, cursor, revision]);
  const current = result?.key === key ? result : null;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    (filter === "active" ? listActiveAreas() : listAreas(filter, cursor))
      .then((page) => {
        if (active) setResult({ key, page, error: "" });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof AuthError && error.status === 401) {
          onSessionEnded();
          return;
        }
        setResult({
          key,
          page: null,
          error: "Não foi possível carregar as áreas. Tente novamente.",
        });
      });
    return () => {
      active = false;
    };
  }, [cursor, filter, key, onSessionEnded]);

  function reload() {
    setCursors([null]);
    setRevision((value) => value + 1);
  }

  async function mutate(
    action: () => Promise<unknown>,
    success: string,
    conflictMessage?: string,
  ) {
    if (actionLock.current) return false;
    actionLock.current = true;
    setPending(true);
    onNotice("");
    setMutationError("");
    try {
      await action();
      onChanged();
      if (!mounted.current) return false;
      onNotice(success);
      reload();
      return true;
    } catch (error) {
      if (!mounted.current) return false;
      if (error instanceof AuthError && error.status === 401) {
        onSessionEnded();
      } else if (
        error instanceof AuthError &&
        (error.status === 404 || error.status === 409)
      ) {
        setMutationError(
          (error.status === 409 ? conflictMessage : undefined) ??
            "Esta área mudou ou não está mais disponível. Revise a lista atualizada e tente novamente.",
        );
        reload();
      } else {
        setMutationError(
          "Não foi possível confirmar a alteração. Atualize a lista antes de tentar novamente.",
        );
        reload();
      }
      return false;
    } finally {
      actionLock.current = false;
      if (mounted.current) setPending(false);
    }
  }

  const clearMutationError = useCallback(() => setMutationError(""), []);

  return {
    filter,
    page: current?.page ?? null,
    loadError: current?.error ?? "",
    loading: current === null,
    pending,
    mutationError,
    clearMutationError,
    hasPrevious: cursors.length > 1,
    changeFilter: (state: AreaState) => {
      setFilter(state);
      reload();
    },
    next: () => {
      const next = current?.page?.nextCursor;
      if (next) setCursors((history) => [...history, next]);
    },
    previous: () => setCursors((history) => history.slice(0, -1)),
    reload,
    save: (fields: AreaFields, area?: Area) =>
      mutate(
        () => (area ? updateArea(area, fields) : createArea(fields)),
        area ? "Área atualizada." : "Área criada.",
      ),
    remove: (area: Area) =>
      mutate(
        () => deleteArea(area),
        "Área excluída.",
        "Não foi possível excluir. A área pode ter mudado ou ter projetos vinculados. Se houver projetos, arquive a área.",
      ),
    move: (area: Area, target: Area, placement: "before" | "after") =>
      mutate(() => moveArea(area, target, placement), "Ordem atualizada."),
    archive: (area: Area) =>
      mutate(
        () => updateArea(area, { archived: !area.archivedAt }),
        area.archivedAt ? "Área restaurada." : "Área arquivada.",
      ),
  };
}
