import { useCallback, useEffect, useRef, useState } from "react";
import { AuthError } from "../../../shared/api/http";
import { createTask, getTask, listTasks, updateTask } from "./tasks-api";
import type {
  Task,
  TaskDetail,
  TaskFields,
  TaskPage,
  TaskState,
} from "./tasks-api";

function errorMessage(error: unknown) {
  if (error instanceof AuthError) {
    if (error.code === "CHECKLIST_ITEM_HAS_HISTORY")
      return "Um item já marcado não pode ser removido do checklist. Cancele e revise a tarefa.";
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
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    page: TaskPage | null;
    error: string;
  } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const mounted = useRef(false);
  const lock = useRef(false);
  const cursor = cursors.at(-1) ?? null;
  const key = JSON.stringify([actionPlanId, filter, cursor, revision]);
  const current = result?.key === key ? result : null;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    listTasks(actionPlanId, filter, cursor)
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
            error: "Não foi possível carregar as tarefas. Tente novamente.",
          });
      });
    return () => {
      active = false;
    };
  }, [actionPlanId, filter, cursor, key, onSessionEnded]);

  function reload() {
    setCursors([null]);
    setRevision((value) => value + 1);
  }

  // One operation at a time; the outcome of a confirmed change is always told.
  async function run<T>(action: () => Promise<T>): Promise<T | null> {
    if (lock.current) return null;
    lock.current = true;
    setPending(true);
    setError("");
    try {
      return await action();
    } catch (error) {
      if (error instanceof AuthError && error.status === 401) onSessionEnded();
      else if (mounted.current) {
        setError(errorMessage(error));
        reload();
      }
      return null;
    } finally {
      lock.current = false;
      if (mounted.current) setPending(false);
    }
  }

  async function mutate(action: () => Promise<Task>, notice: string) {
    const saved = await run(async () => {
      onNotice("");
      return action();
    });
    if (!saved) return false;
    onNotice(notice);
    if (mounted.current) reload();
    return true;
  }

  const clearError = useCallback(() => setError(""), []);

  return {
    filter,
    page: current?.page ?? null,
    loading: current === null,
    loadError: current?.error ?? "",
    pending,
    error,
    clearError,
    reload,
    changeFilter: (value: TaskState) => {
      setFilter(value);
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
    save: (fields: TaskFields, task?: Task) =>
      mutate(
        () =>
          task ? updateTask(task, fields) : createTask(actionPlanId, fields),
        task ? "Tarefa atualizada." : "Tarefa criada.",
      ),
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
