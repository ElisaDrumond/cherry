import { useState } from "react";
import { FormDialog } from "../../../shared/ui/FormDialog";
import { useDirty } from "../../../shared/ui/useDirty";
import { civilToday } from "../projects/civil-calendar";
import { ProjectPeriodFields } from "../projects/ProjectPeriodFields";
import { PriorityChips } from "../projects/ProjectPriority";
import { isPriority } from "../projects/projects-api";
import { TaskChecklistField } from "./TaskChecklistField";
import type { ChecklistDraft } from "./TaskChecklistField";
import type { Task, TaskFields } from "./tasks-api";

export function TaskForm({
  task,
  initialTitle = "",
  timezone,
  pending,
  error,
  onSave,
  onCancel,
}: {
  task?: Task;
  initialTitle?: string;
  timezone: string;
  pending: boolean;
  error: string;
  onSave: (fields: TaskFields) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(task?.title ?? initialTitle);
  const [notes, setNotes] = useState(task?.notes ?? "");
  const [due, setDue] = useState(task?.dueDate ?? null);
  const [priority, setPriority] = useState(task?.priority ?? "");
  const [estimate, setEstimate] = useState(
    task?.estimateMinutes?.toString() ?? "",
  );
  const [checklist, setChecklist] = useState<ChecklistDraft[]>(
    () =>
      task?.checklist.map(({ id, label }) => ({ key: id, id, label })) ?? [],
  );
  const fields: TaskFields = {
    title: title.trim(),
    notes: notes.trim() || null,
    dueDate: due,
    // An old value outside the list is left as it is.
    ...(priority === ""
      ? { priority: null }
      : isPriority(priority)
        ? { priority }
        : {}),
    estimateMinutes: estimate ? Number(estimate) : null,
    checklist: checklist
      .map(({ id, label }) => ({ ...(id ? { id } : {}), label: label.trim() }))
      .filter(({ label }) => label),
  };

  return (
    <FormDialog
      title={task ? "Editar tarefa" : "Nova tarefa"}
      titleId="task-form-title"
      dirty={useDirty(fields)}
      pending={pending}
      canSubmit={fields.title !== ""}
      submitLabel="Salvar tarefa"
      error={error}
      onSubmit={() => onSave(fields)}
      onClose={onCancel}
    >
      <div>
        <label className="cherry-label" htmlFor="task-title">
          Nome (obrigatório)
        </label>
        <input
          data-dialog-initial-focus
          id="task-title"
          className="cherry-input"
          required
          maxLength={120}
          value={title}
          disabled={pending}
          placeholder="Ex.: Marcar aula experimental"
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>
      <ProjectPeriodFields
        prefix="task"
        dueOnly
        restrictPast={false}
        today={civilToday(timezone)}
        start={null}
        due={due}
        disabled={pending}
        onChange={(_, value) => setDue(value)}
        beside={
          <div>
            <label className="cherry-label" htmlFor="task-estimate">
              Estimativa em minutos
            </label>
            <input
              id="task-estimate"
              className="cherry-input"
              type="number"
              inputMode="numeric"
              min={1}
              max={2147483647}
              step={1}
              value={estimate}
              disabled={pending}
              onChange={(event) => setEstimate(event.target.value)}
            />
          </div>
        }
      />
      <PriorityChips
        prefix="task"
        value={priority}
        disabled={pending}
        onChange={setPriority}
      />
      <div>
        <label className="cherry-label" htmlFor="task-notes">
          Notas
        </label>
        <textarea
          id="task-notes"
          className="cherry-input"
          rows={2}
          maxLength={10000}
          value={notes}
          disabled={pending}
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>
      <TaskChecklistField
        items={checklist}
        disabled={pending}
        onChange={setChecklist}
      />
    </FormDialog>
  );
}
