import type { ReactNode } from "react";
import { StatusGlyph } from "../../../shared/ui/StatusGlyph";
import { ProjectPriorityTag } from "../projects/ProjectPriority";
import { OCCURRENCE_TONES } from "../status-tone";
import {
  checklistLabel,
  dueLabel,
  estimateLabel,
  isOpenStatus,
  taskStatusLabel,
} from "./task-labels";
import type { Task } from "./tasks-api";

export function TaskRow({
  task,
  disabled,
  readOnly,
  selected,
  onToggle,
  onOpen,
  menu,
}: {
  task: Task;
  disabled: boolean;
  readOnly: boolean;
  selected: boolean;
  onToggle: () => void;
  onOpen: () => void;
  menu: ReactNode;
}) {
  const status = task.occurrence?.status ?? "TODO";
  const tone = OCCURRENCE_TONES[status];
  const toggleLabel = `${isOpenStatus(status) ? "Concluir" : "Reabrir"} ${task.title}`;
  return (
    <li
      className="cherry-task-row"
      data-task-id={task.id}
      data-tone={tone}
      data-selected={selected ? "" : undefined}
    >
      <button
        type="button"
        id={`task-toggle-${task.id}`}
        className="cherry-task-toggle"
        aria-label={toggleLabel}
        title={toggleLabel}
        disabled={
          disabled || readOnly || task.archivedAt !== null || !task.occurrence
        }
        onClick={onToggle}
      >
        <StatusGlyph tone={tone} />
      </button>
      <button
        type="button"
        id={`task-open-${task.id}`}
        className="cherry-task-name"
        disabled={disabled}
        aria-label={`Ver tarefa ${task.title}`}
        onClick={onOpen}
      >
        {task.title}
      </button>
      <div className="cherry-task-facts">
        <span className="cherry-task-items-count">{checklistLabel(task)}</span>
        <span className="cherry-task-estimate">
          {estimateLabel(task.estimateMinutes)}
        </span>
        <span className="cherry-task-priority">
          {task.priority && <ProjectPriorityTag value={task.priority} />}
        </span>
        <span className="cherry-date">{dueLabel(task)}</span>
        <span className="cherry-state" data-tone={tone}>
          {taskStatusLabel(task)}
        </span>
      </div>
      {menu}
    </li>
  );
}
