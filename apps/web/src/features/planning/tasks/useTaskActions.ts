import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isOpenStatus } from "./task-labels";
import { useTaskSelection } from "./task-selection";
import type { TaskModal } from "./TaskDialogs";
import type {
  OccurrenceStatus,
  Task,
  TaskDetail,
  TaskFields,
} from "./tasks-api";
import type { useTasks } from "./useTasks";

const PANEL_TITLE = "task-panel-title";

// The task alone does not say which date is open, so the panel keeps its own.
function withTask(shown: TaskDetail, latest: TaskDetail): TaskDetail {
  return latest.occurrence
    ? latest
    : {
        ...latest,
        occurrence: shown.occurrence,
        futureSessions: shown.futureSessions,
        previous: shown.previous,
        next: shown.next,
      };
}

// Rules shared by the plan, the Inbox and the expanded plan.
export function useTaskActions(
  state: ReturnType<typeof useTasks>,
  {
    busy,
    fallbackFocusId,
    onCreated,
  }: {
    busy: boolean;
    fallbackFocusId: string;
    /** Runs after the full form creates a task; returns what gets focus. */
    onCreated?: () => string;
  },
) {
  const { taskId, select } = useTaskSelection();
  const [modal, setModal] = useState<TaskModal | null>(null);
  const [detail, setDetail] = useState<TaskDetail | null>(null);
  const focusTarget = useRef<string | null>(null);
  // Another list may have opened its own task meanwhile.
  const opened = detail?.id === taskId ? detail : null;
  const ownsSelection = useRef(false);

  useEffect(() => {
    ownsSelection.current = opened !== null;
  }, [opened]);
  useEffect(
    () => () => {
      if (ownsSelection.current) select(null);
    },
    [select],
  );

  // Before paint: a late effect could consume the target of the next action.
  useLayoutEffect(() => {
    if (modal || state.pending || state.loading || !focusTarget.current) return;
    const target = document.getElementById(focusTarget.current);
    focusTarget.current = null;
    if (
      target &&
      !(target instanceof HTMLButtonElement && target.disabled) &&
      !target.closest("[hidden]")
    )
      target.focus();
    else document.getElementById(fallbackFocusId)?.focus();
  }, [modal, detail, state.pending, state.loading, fallbackFocusId]);

  // Finished work lists every date of a series; other lists show one per task.
  const everyDate =
    state.statusFilter === "DONE" || state.statusFilter === "CANCELLED";
  function rowId(task: Task) {
    return everyDate && task.recurrence && task.occurrence
      ? task.occurrence.id
      : task.id;
  }

  function show(value: TaskModal, returnTo: string) {
    state.clearError();
    focusTarget.current = returnTo;
    setModal(value);
  }

  function close() {
    setModal(null);
  }

  function load(task: Task) {
    return task.occurrence
      ? state.loadOccurrence(task)
      : state.loadForAction(task.id);
  }

  function closePanel() {
    if (!opened) return;
    focusTarget.current = `task-open-${rowId(opened)}`;
    setDetail(null);
    select(null);
  }

  // The open panel always shows the version that was confirmed.
  async function refreshPanel(task: Task) {
    if (opened?.id !== task.id) return;
    // Another date of the same series may be the one on screen.
    const current = await load(opened);
    if (current)
      setDetail((shown) => (shown?.id === current.id ? current : shown));
  }

  async function confirmStatus(task: TaskDetail, status: OccurrenceStatus) {
    if (!(await state.changeStatus(task, status))) return;
    close();
    await refreshPanel(task);
  }

  // Cancelling is always confirmed; completing only when time is reserved.
  function applyStatus(
    task: TaskDetail,
    status: OccurrenceStatus,
    returnTo: string,
  ) {
    if (
      status === "CANCELLED" ||
      (status === "DONE" && task.futureSessions > 0)
    )
      show({ kind: "status", status, task }, returnTo);
    else {
      focusTarget.current = returnTo;
      void confirmStatus(task, status);
    }
  }

  return {
    modal,
    opened,
    disabled: busy || state.pending || state.loading || modal !== null,
    rowId,
    close,
    closePanel,
    openDate: async (id: string) => {
      if (!opened?.occurrence) return;
      const current = await state.loadOccurrence({
        ...opened,
        occurrence: { ...opened.occurrence, id },
      });
      focusTarget.current = PANEL_TITLE;
      if (current)
        setDetail((shown) => (shown?.id === current.id ? current : shown));
    },
    confirmStatus,
    changeStatus: (task: TaskDetail, status: OccurrenceStatus) =>
      applyStatus(task, status, PANEL_TITLE),
    toggleDone: async (task: Task) => {
      if (!task.occurrence) return;
      const { status } = task.occurrence;
      const returnTo = `task-toggle-${rowId(task)}`;
      if (status === "DONE" || status === "CANCELLED") {
        applyStatus({ ...task, futureSessions: 0 }, "TODO", returnTo);
        return;
      }
      const current = await state.loadOccurrence(task);
      if (current) applyStatus(current, "DONE", returnTo);
      else focusTarget.current = returnTo;
    },
    openTask: async (task: Task) => {
      const current = await load(task);
      focusTarget.current = current ? PANEL_TITLE : `task-open-${rowId(task)}`;
      if (!current) return;
      setDetail(current);
      select(current.id);
    },
    openForm: async (task: Task, kind: "edit" | "archive") => {
      const current = await state.loadForAction(task.id);
      const returnTo = `task-menu-trigger-${rowId(task)}`;
      if (current) show({ kind, task: current }, returnTo);
      else focusTarget.current = returnTo;
    },
    // After a 409: the same question again, about what is there now.
    review: async () => {
      if (modal?.kind !== "archive" && modal?.kind !== "status") return;
      const current =
        modal.kind === "archive"
          ? await state.loadForAction(modal.task.id)
          : await load(modal.task);
      if (!current) return;
      setDetail((shown) =>
        shown?.id === current.id ? withTask(shown, current) : shown,
      );
      const settled =
        modal.kind === "archive"
          ? current.archivedAt !== null
          : !current.occurrence || !isOpenStatus(current.occurrence.status);
      setModal(settled ? null : { ...modal, task: current });
    },
    // The form starts over from the version saved elsewhere.
    useLatest: (task: TaskDetail) => setModal({ kind: "edit", task }),
    editOpened: () => {
      if (opened) show({ kind: "edit", task: opened }, PANEL_TITLE);
    },
    create: (title: string, returnTo: string) =>
      show({ kind: "create", title }, returnTo),
    dismissPanel: () => select(null),
    save: async (fields: TaskFields, task?: TaskDetail) => {
      const result = await state.save(fields, task);
      if (result.kind === "conflict") {
        const { latest } = result;
        setDetail((shown) =>
          shown?.id === latest.id ? withTask(shown, latest) : shown,
        );
      }
      if (result.kind !== "saved") return result;
      close();
      if (task) await refreshPanel(task);
      else if (onCreated) focusTarget.current = onCreated();
      return result;
    },
    archive: async (task: TaskDetail) => {
      if (!(await state.archive(task))) return;
      close();
      if (opened?.id === task.id) closePanel();
    },
    restore: async (task: Task) => {
      focusTarget.current = `task-menu-trigger-${rowId(task)}`;
      if ((await state.restore(task)) && opened?.id === task.id) closePanel();
    },
    mark: async (task: TaskDetail, itemId: string, isDone: boolean) => {
      const updated = await state.markItem(task, itemId, isDone);
      if (updated)
        setDetail((shown) => (shown?.id === updated.id ? updated : shown));
    },
  };
}
