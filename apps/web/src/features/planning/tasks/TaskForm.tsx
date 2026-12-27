import { useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../../shared/ui/Button";
import { Snackbar } from "../../../shared/ui/Snackbar";
import { civilToday } from "../projects/civil-calendar";
import { ProjectPeriodFields } from "../projects/ProjectPeriodFields";
import { ProjectPriorityPicker } from "../projects/ProjectPriority";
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
  onDismissError,
  onSave,
  onCancel,
}: {
  task?: Task;
  initialTitle?: string;
  timezone: string;
  pending: boolean;
  error: string;
  onDismissError: () => void;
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

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    onSave({
      title: title.trim(),
      notes: notes.trim() || null,
      dueDate: due,
      ...(priority === ""
        ? { priority: null }
        : isPriority(priority)
          ? { priority }
          : {}),
      estimateMinutes: estimate ? Number(estimate) : null,
      checklist: checklist
        .map(({ id, label }) => ({
          ...(id ? { id } : {}),
          label: label.trim(),
        }))
        .filter(({ label }) => label),
    });
  }

  return (
    <form className="cherry-area-form" onSubmit={submit}>
      <Snackbar tone="error" message={error} onDismiss={onDismissError} />
      <label htmlFor="task-title">Nome</label>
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
      <label htmlFor="task-notes">Notas (opcional)</label>
      <textarea
        id="task-notes"
        className="cherry-input"
        rows={2}
        maxLength={10000}
        value={notes}
        disabled={pending}
        onChange={(event) => setNotes(event.target.value)}
      />
      <ProjectPeriodFields
        prefix="task"
        dueOnly
        restrictPast={false}
        today={civilToday(timezone)}
        start={null}
        due={due}
        disabled={pending}
        onChange={(_, value) => setDue(value)}
      />
      <label htmlFor="task-estimate">Estimativa em minutos (opcional)</label>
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
      <ProjectPriorityPicker
        prefix="task"
        value={priority}
        disabled={pending}
        onChange={setPriority}
      />
      <TaskChecklistField
        items={checklist}
        disabled={pending}
        onChange={setChecklist}
      />
      <div className="cherry-modal-actions">
        <Button variant="secondary" disabled={pending} onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" busy={pending} disabled={!title.trim()}>
          Salvar tarefa
        </Button>
      </div>
    </form>
  );
}
