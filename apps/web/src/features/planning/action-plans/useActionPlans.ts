import { useCallback, useEffect, useRef, useState } from "react";
import { AuthError } from "../../../shared/api/http";
import {
  createActionPlan,
  deleteActionPlan,
  getActionPlan,
  listActionPlans,
  moveActionPlan,
  updateActionPlan,
} from "./action-plans-api";
import type {
  ActionPlan,
  ActionPlanDetail,
  ActionPlanFields,
  ActionPlanPage,
} from "./action-plans-api";
import { resolveConflict } from "../edit-conflict";
import type { SaveResult } from "../edit-conflict";
import type { ProjectDetail, ProjectFilter } from "../projects/projects-api";

export function useActionPlans(
  projectId: string,
  onSessionEnded: () => void,
  onNotice: (message: string) => void,
  refreshProject: () => Promise<ProjectDetail | null>,
  onProjectStale: () => void,
) {
  const [filter, setFilter] = useState<ProjectFilter>("current");
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    page: ActionPlanPage | null;
    error: string;
  } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  // The confirmation on screen was reviewed on data that has changed since.
  const [stale, setStale] = useState(false);
  const mounted = useRef(false);
  const lock = useRef(false);
  const cursor = cursors.at(-1) ?? null;
  const key = JSON.stringify([projectId, filter, cursor, revision]);
  const current = result?.key === key ? result : null;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    listActionPlans(projectId, filter, cursor)
      .then((page) => {
        if (active) setResult({ key, page, error: "" });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof AuthError && error.status === 401)
          onSessionEnded();
        else
          setResult({
            key,
            page: null,
            error: "Não foi possível carregar os planos. Tente novamente.",
          });
      });
    return () => {
      active = false;
    };
  }, [projectId, filter, cursor, key, onSessionEnded]);
  function reload() {
    setCursors([null]);
    setRevision((value) => value + 1);
  }
  async function failure(error: unknown) {
    if (!mounted.current) return;
    if (error instanceof AuthError && error.status === 401) {
      onSessionEnded();
      return;
    }
    setStale(
      error instanceof AuthError &&
        error.status === 409 &&
        error.code !== "PLAN_HAS_TASKS",
    );
    setError(
      error instanceof AuthError && error.status === 400
        ? "Revise os campos e o período previsto do plano."
        : error instanceof AuthError && error.code === "PLAN_HAS_TASKS"
          ? "Este plano tem tarefas vinculadas e não pode ser excluído. Arquive-o para preservar o histórico."
          : error instanceof AuthError &&
              (error.status === 404 || error.status === 409)
            ? "O plano, o projeto ou o impacto de sessões mudou. Feche, atualize e revise antes de tentar novamente."
            : "Não foi possível confirmar a operação. Atualize antes de tentar novamente.",
    );
    reload();
    try {
      await refreshProject();
    } catch (refreshError) {
      if (refreshError instanceof AuthError && refreshError.status === 401)
        onSessionEnded();
    }
  }
  // The change is already confirmed here: a failed refresh is not a failed change.
  async function refreshAfterChange(): Promise<"fresh" | "stale" | "ended"> {
    try {
      return (await refreshProject()) ? "fresh" : "stale";
    } catch (error) {
      return error instanceof AuthError && error.status === 401
        ? "ended"
        : "stale";
    }
  }
  // `recover` answers for a refused change that needs no error message.
  async function mutate(
    action: () => Promise<unknown>,
    notice: string,
    recover?: (error: unknown) => Promise<boolean>,
  ) {
    if (lock.current) return false;
    lock.current = true;
    setPending(true);
    setError("");
    setStale(false);
    onNotice("");
    try {
      const project = await refreshProject();
      if (!project || project.status === "ARCHIVED") throw new AuthError(409);
      await action();
      const outcome = await refreshAfterChange();
      if (!mounted.current) return false;
      if (outcome === "ended") {
        onSessionEnded();
        return true;
      }
      reload();
      if (outcome === "stale") {
        onNotice(
          `${notice.replace(/\.$/, "")}, mas não foi possível atualizar a tela. Recarregando os dados do projeto.`,
        );
        onProjectStale();
      } else {
        onNotice(notice);
      }
      return true;
    } catch (error) {
      if (recover && (await recover(error))) {
        if (mounted.current) reload();
      } else await failure(error);
      return false;
    } finally {
      lock.current = false;
      if (mounted.current) setPending(false);
    }
  }
  const clearError = useCallback(() => setError(""), []);
  return {
    filter,
    page: current?.page ?? null,
    loading: current === null,
    loadError: current?.error ?? "",
    pending,
    error,
    stale,
    clearError,
    reload,
    changeFilter: (value: ProjectFilter) => {
      setFilter(value);
      reload();
    },
    hasPrevious: cursors.length > 1,
    previous: () => setCursors((history) => history.slice(0, -1)),
    next: () => {
      const next = current?.page?.nextCursor;
      if (next) setCursors((history) => [...history, next]);
    },
    loadForAction: async (id: string) => {
      if (lock.current) return null;
      lock.current = true;
      setPending(true);
      setError("");
      try {
        const [plan] = await Promise.all([
          getActionPlan(projectId, id),
          refreshProject(),
        ]);
        if (!mounted.current) return null;
        setStale(false);
        return plan;
      } catch (error) {
        await failure(error);
        return null;
      } finally {
        lock.current = false;
        if (mounted.current) setPending(false);
      }
    },
    save: async (
      fields: ActionPlanFields,
      plan?: ActionPlan,
    ): Promise<SaveResult<ActionPlanDetail>> => {
      if (!plan)
        return (await mutate(
          () => createActionPlan(projectId, fields),
          "Plano criado.",
        ))
          ? { kind: "saved" }
          : { kind: "failed" };
      let refused: SaveResult<ActionPlanDetail> = { kind: "failed" };
      const saved = await mutate(
        () => updateActionPlan(plan, fields),
        "Plano atualizado.",
        async (error) => {
          refused = await resolveConflict(error, plan, () =>
            getActionPlan(projectId, plan.id),
          );
          return refused.kind !== "failed";
        },
      );
      return saved ? { kind: "saved" } : refused;
    },
    remove: (plan: ActionPlan) =>
      mutate(() => deleteActionPlan(plan), "Plano excluído."),
    transition: (
      plan: ActionPlan,
      fields: Partial<ActionPlanFields> & { expectedFutureSessions?: number },
    ) =>
      mutate(
        () => updateActionPlan(plan, fields),
        fields.status === "ARCHIVED" ? "Plano arquivado." : "Plano restaurado.",
      ),
    move: (
      plan: ActionPlan,
      target: ActionPlan,
      placement: "before" | "after",
    ) =>
      mutate(
        () => moveActionPlan(plan, target, placement),
        "Ordem dos planos atualizada.",
      ),
    moveAdjacent: (plan: ActionPlan, offset: -1 | 1) =>
      mutate(async () => {
        const items = current?.page?.items ?? [];
        const index = items.findIndex((item) => item.id === plan.id);
        if (index < 0) throw new Error("A lista de planos mudou. Atualize.");
        let target: ActionPlan | undefined = items[index + offset];
        if (!target && offset === -1 && cursors.length > 1)
          target = (
            await listActionPlans(projectId, "current", cursors.at(-2) ?? null)
          ).items.at(-1);
        if (!target && offset === 1 && current?.page?.nextCursor)
          target = (
            await listActionPlans(projectId, "current", current.page.nextCursor)
          ).items[0];
        if (!target)
          throw new Error("O destino mudou. Atualize a lista de planos.");
        await moveActionPlan(plan, target, offset === -1 ? "before" : "after");
      }, "Ordem dos planos atualizada."),
  };
}
