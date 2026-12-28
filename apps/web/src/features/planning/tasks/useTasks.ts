import { useCallback, useEffect, useRef, useState } from "react";
import { AuthError } from "../../../shared/api/http";
import { formatShortDate } from "../projects/projects-api";
import { resolveConflict } from "../edit-conflict";
import type { SaveResult } from "../edit-conflict";
import {
  getOccurrence,
  listOccurrences,
  markChecklistItem,
  updateOccurrence,
} from "./occurrences-api";
import type { OccurrenceFilter } from "./occurrences-api";
import { createTask, getTask, updateTask } from "./tasks-api";
import type {
  OccurrenceStatus,
  Task,
  TaskDetail,
  TaskFields,
  TaskPage,
  TaskState,
} from "./tasks-api";

const STATUS_NOTICES: Record<OccurrenceStatus, string> = {
  TODO: "Tarefa marcada como pendente.",
  IN_PROGRESS: "Tarefa em andamento.",
  DONE: "Tarefa concluída.",
  CANCELLED: "Tarefa cancelada.",
};

// The row moves on to the next date, so the notice names the one that changed.
function statusNotice(task: Task, status: OccurrenceStatus) {
  const date = task.recurrence && task.occurrence?.plannedDate;
  return date
    ? STATUS_NOTICES[status].replace(
        "Tarefa",
        `Tarefa de ${formatShortDate(date)}`,
      )
    : STATUS_NOTICES[status];
}

function errorMessage(error: unknown) {
  if (error instanceof AuthError) {
    if (error.code === "RECURRENCE_WITHOUT_DATES")
      return "Essa repetição não gera nenhuma data. Revise os dias, o intervalo e o término.";
    if (error.code === "CHECKLIST_ITEM_HAS_HISTORY")
      return "Um item já marcado não pode ser removido do checklist. Cancele e revise a tarefa.";
    if (error.code === "INVALID_OCCURRENCE_TRANSITION")
      return "Essa mudança de estado não é mais possível. Feche e abra a tarefa para ver o estado atual.";
    if (error.code === "OCCURRENCE_CLOSED")
      return "A tarefa já foi concluída ou cancelada. Reabra antes de alterar o checklist.";
    if (error.status === 400) return "Revise os campos da tarefa.";
    if (error.status === 404 || error.status === 409)
      return "A tarefa, o plano ou o impacto de sessões mudou. Feche, atualize e revise antes de tentar novamente.";
  }
  return "Não foi possível confirmar a operação. Feche e confira a lista antes de tentar novamente.";
}

export function useTasks(
  actionPlanId: string | null,
  onSessionEnded: () => void,
  onNotice: (message: string) => void,
) {
  const [filter, setFilter] = useState<TaskState>("active");
  const [statusFilter, setStatusFilter] = useState<OccurrenceFilter>("all");
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    query: string;
    page: TaskPage | null;
    error: string;
  } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  // The confirmation on screen was reviewed on data that has changed since.
  const [stale, setStale] = useState(false);
  const mounted = useRef(false);
  const lock = useRef(false);
  const cursor = cursors.at(-1) ?? null;
  const query = JSON.stringify([actionPlanId, filter, statusFilter, cursor]);
  const key = `${revision}:${query}`;
  const current = result?.key === key ? result : null;
  // Reloading the same query keeps its rows on screen until the new ones come.
  const shown = result?.query === query ? result.page : null;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    listOccurrences(actionPlanId, filter, statusFilter, cursor)
      .then((page) => {
        if (active) setResult({ key, query, page, error: "" });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof AuthError && error.status === 401)
          onSessionEnded();
        else
          setResult({
            key,
            query,
            page: null,
            error: "Não foi possível carregar as tarefas. Tente novamente.",
          });
      });
    return () => {
      active = false;
    };
  }, [actionPlanId, filter, statusFilter, cursor, query, key, onSessionEnded]);

  function reload() {
    setCursors([null]);
    setRevision((value) => value + 1);
  }

  // One operation at a time; the outcome of a confirmed change is always told.
  // `recover` answers for a refused change that needs no error message.
  async function run<T>(
    action: () => Promise<T>,
    recover?: (error: unknown) => Promise<boolean>,
  ): Promise<T | null> {
    if (lock.current) return null;
    lock.current = true;
    setPending(true);
    setError("");
    try {
      const value = await action();
      if (mounted.current) setStale(false);
      return value;
    } catch (error) {
      const recovered = recover ? await recover(error) : false;
      if (error instanceof AuthError && error.status === 401) onSessionEnded();
      else if (mounted.current) {
        if (!recovered) {
          setError(errorMessage(error));
          setStale(
            (stale) =>
              stale ||
              (error instanceof AuthError &&
                error.status === 409 &&
                error.code === null),
          );
        }
        reload();
      }
      return null;
    } finally {
      lock.current = false;
      if (mounted.current) setPending(false);
    }
  }

  async function mutate(
    action: () => Promise<Task>,
    notice: string,
    recover?: (error: unknown) => Promise<boolean>,
  ) {
    const saved = await run(async () => {
      onNotice("");
      return action();
    }, recover);
    if (!saved) return false;
    onNotice(notice);
    if (mounted.current) reload();
    return true;
  }

  const clearError = useCallback(() => setError(""), []);

  return {
    filter,
    page: shown,
    loading: current === null,
    loadError: current?.error ?? "",
    pending,
    error,
    stale,
    clearError,
    reload,
    changeFilter: (value: TaskState) => {
      setFilter(value);
      reload();
    },
    statusFilter,
    changeStatusFilter: (value: OccurrenceFilter) => {
      setStatusFilter(value);
      reload();
    },
    hasPrevious: cursors.length > 1,
    previous: () => setCursors((history) => history.slice(0, -1)),
    next: () => {
      const next = current?.page?.nextCursor;
      if (next) setCursors((history) => [...history, next]);
    },
    loadForAction: async (id: string): Promise<TaskDetail | null> => {
      const task = await run(() => getTask(actionPlanId, id));
      return mounted.current ? task : null;
    },
    // Impact and version of the occurrence itself, not of the whole task.
    loadOccurrence: async (task: Task): Promise<TaskDetail | null> => {
      const current = await run(() => getOccurrence(task));
      return mounted.current ? current : null;
    },
    changeStatus: (task: TaskDetail, status: OccurrenceStatus) =>
      mutate(
        () =>
          updateOccurrence(task, {
            status,
            ...(status === "DONE" || status === "CANCELLED"
              ? { expectedFutureSessions: task.futureSessions }
              : {}),
          }),
        statusNotice(task, status),
      ),
    // The checkbox is the feedback: no notice, and the list does not change.
    markItem: async (
      task: TaskDetail,
      itemId: string,
      isDone: boolean,
    ): Promise<TaskDetail | null> => {
      const saved = await run(() => markChecklistItem(task, itemId, isDone));
      return saved && mounted.current
        ? {
            ...saved,
            futureSessions: task.futureSessions,
            previous: task.previous,
            next: task.next,
          }
        : null;
    },
    save: async (
      fields: TaskFields,
      task?: Task,
    ): Promise<SaveResult<TaskDetail>> => {
      if (!task) {
        const created = await mutate(
          () => createTask(actionPlanId, fields),
          "Tarefa criada.",
        );
        // A new task is never hidden by the filters in use.
        if (created && mounted.current) {
          setFilter("active");
          setStatusFilter((value) => (value === "TODO" ? value : "all"));
        }
        return { kind: created ? "saved" : "failed" };
      }
      let refused: SaveResult<TaskDetail> = { kind: "failed" };
      const saved = await mutate(
        () => updateTask(task, fields),
        "Tarefa atualizada.",
        async (error) => {
          refused = await resolveConflict(error, task, () =>
            getTask(actionPlanId, task.id),
          );
          return refused.kind !== "failed";
        },
      );
      return saved ? { kind: "saved" } : refused;
    },
    archive: (task: TaskDetail) =>
      mutate(
        () =>
          updateTask(task, {
            archived: true,
            expectedFutureSessions: task.futureSessions,
          }),
        "Tarefa arquivada.",
      ),
    restore: (task: Task) =>
      mutate(() => updateTask(task, { archived: false }), "Tarefa restaurada."),
  };
}
