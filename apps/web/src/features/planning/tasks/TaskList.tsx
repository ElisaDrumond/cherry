import { createPortal } from "react-dom";
import { PlanningActionsMenu } from "../PlanningActionsMenu";
import { useTaskSelection } from "./task-selection";
import { TaskDialogs } from "./TaskDialogs";
import { TaskPanel } from "./TaskPanel";
import { TaskRow } from "./TaskRow";
import type { useTaskActions } from "./useTaskActions";
import type { useTasks } from "./useTasks";

// The rows of a list with their panel and dialogs, wherever the list appears.
export function TaskList({
  state,
  actions,
  label,
  planTitle,
  timezone,
  readOnly,
}: {
  state: ReturnType<typeof useTasks>;
  actions: ReturnType<typeof useTaskActions>;
  label: string;
  planTitle: string;
  timezone: string;
  readOnly: boolean;
}) {
  const { slot } = useTaskSelection();
  const { opened, disabled } = actions;
  const items = state.page?.items ?? [];
  return (
    <>
      {items.length > 0 && (
        <ul className="cherry-task-list" aria-label={label}>
          {items.map((task) => (
            <TaskRow
              key={actions.rowId(task)}
              rowId={actions.rowId(task)}
              task={task}
              disabled={disabled}
              readOnly={readOnly}
              selected={
                opened !== null && actions.rowId(opened) === actions.rowId(task)
              }
              onToggle={() => void actions.toggleDone(task)}
              onOpen={() => void actions.openTask(task)}
              menu={
                !readOnly && (
                  <PlanningActionsMenu
                    record={{
                      id: actions.rowId(task),
                      title: task.title,
                      status: task.archivedAt ? "ARCHIVED" : "ACTIVE",
                    }}
                    prefix="task"
                    disabled={disabled}
                    onEdit={() => void actions.openForm(task, "edit")}
                    onArchive={() =>
                      void (task.archivedAt
                        ? actions.restore(task)
                        : actions.openForm(task, "archive"))
                    }
                  />
                )
              }
            />
          ))}
        </ul>
      )}
      {opened &&
        slot &&
        createPortal(
          <TaskPanel
            task={opened}
            state={state}
            planTitle={planTitle}
            timezone={timezone}
            readOnly={readOnly}
            showError={!actions.modal}
            onEdit={actions.editOpened}
            onStatus={(status) => actions.changeStatus(opened, status)}
            onMark={(itemId, isDone) =>
              void actions.mark(opened, itemId, isDone)
            }
            onDate={(id) => void actions.openDate(id)}
            onClose={actions.closePanel}
          />,
          slot,
        )}
      <TaskDialogs actions={actions} state={state} timezone={timezone} />
    </>
  );
}
