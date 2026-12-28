import { useState } from "react";
import { FormDialog } from "../../../shared/ui/FormDialog";
import { useDirty } from "../../../shared/ui/useDirty";
import { civilToday } from "../projects/civil-calendar";
import { ProjectPeriodFields } from "../projects/ProjectPeriodFields";
import { PriorityChips } from "../projects/ProjectPriority";
import {
  formatProjectDate,
  isPriority,
  PRIORITY_LABELS,
} from "../projects/projects-api";
import type { SaveResult } from "../edit-conflict";
import { useEditConflict } from "../useEditConflict";
import type { FieldView } from "../useEditConflict";
import {
  deviceTimezone,
  NO_RECURRENCE,
  readDraft,
  recurrenceLabel,
  recurrencePeriod,
} from "./recurrence";
import { RecurrenceFields } from "./RecurrenceFields";
import { estimateLabel } from "./task-labels";
import { TaskChecklistField } from "./TaskChecklistField";
import type { ChecklistDraft } from "./TaskChecklistField";
import type { Task, TaskDetail, TaskFields } from "./tasks-api";

const VIEWS: FieldView<TaskFields>[] = [
  { key: "title", label: "Nome", show: ({ title }) => title },
  {
    key: "dueDate",
    label: "Prazo",
    show: ({ dueDate }) => formatProjectDate(dueDate),
  },
  {
    key: "estimateMinutes",
    label: "Estimativa",
    show: ({ estimateMinutes }) =>
      estimateLabel(estimateMinutes) || "Sem estimativa",
  },
  {
    key: "priority",
    label: "Prioridade",
    show: ({ priority }) =>
      priority
        ? PRIORITY_LABELS[priority]
        : priority === null
          ? "Sem prioridade"
          : "Valor anterior",
  },
  {
    key: "notes",
    label: "Notas",
    show: ({ notes }) => notes ?? "Sem notas",
  },
  {
    key: "checklist",
    label: "Checklist",
    show: ({ checklist }) =>
      checklist.map(({ label }) => label).join(", ") || "Sem itens",
  },
];

const toFields = (task: Task): TaskFields => ({
  title: task.title,
  notes: task.notes,
  dueDate: task.dueDate,
  ...(task.priority === null
    ? { priority: null }
    : isPriority(task.priority)
      ? { priority: task.priority }
      : {}),
  estimateMinutes: task.estimateMinutes,
  checklist: task.checklist.map(({ id, label }) => ({ id, label })),
});

export function TaskForm({
  task,
  initialTitle = "",
  timezone,
  pending,
  error,
  onSave,
  onUseLatest,
  onCancel,
}: {
  task?: TaskDetail;
  initialTitle?: string;
  timezone: string;
  pending: boolean;
  error: string;
  onSave: (
    fields: TaskFields,
    task?: TaskDetail,
  ) => Promise<SaveResult<TaskDetail>>;
  onUseLatest: (task: TaskDetail) => void;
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
  const [repeat, setRepeat] = useState(NO_RECURRENCE);
  const [ruleTimezone] = useState(() => deviceTimezone(timezone));
  const ruleToday = civilToday(ruleTimezone);
  const repeats = repeat.frequency !== "NONE";
  const recurrence = readDraft(repeat, ruleToday, ruleTimezone);
  const fields: TaskFields = {
    title: title.trim(),
    notes: notes.trim() || null,
    dueDate: repeats ? null : due,
    ...(recurrence ? { recurrence } : {}),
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
  const conflict = useEditConflict({
    noun: "Esta tarefa",
    record: task,
    fields,
    toFields,
    views: VIEWS,
    pending,
    onSave,
    onUseLatest,
    onClose: onCancel,
  });

  const estimateField = (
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
  );

  return (
    <FormDialog
      title={task ? "Editar tarefa" : "Nova tarefa"}
      titleId="task-form-title"
      dirty={useDirty({ fields, repeat })}
      pending={pending}
      canSubmit={fields.title !== "" && (!repeats || recurrence !== null)}
      submitLabel="Salvar tarefa"
      error={error}
      notice={conflict.notice}
      onSubmit={conflict.submit}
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
      {!task && (
        <RecurrenceFields
          draft={repeat}
          today={ruleToday}
          timezone={ruleTimezone}
          disabled={pending}
          onChange={setRepeat}
        />
      )}
      {task?.recurrence && (
        <p className="cherry-note">
          {recurrenceLabel(task.recurrence)}.{" "}
          {recurrencePeriod(task.recurrence)}. O que você editar aqui vale para
          todas as datas; a repetição ainda não pode ser alterada.
        </p>
      )}
      {repeats || task?.recurrence ? (
        <div className="cherry-project-form-grid">{estimateField}</div>
      ) : (
        <ProjectPeriodFields
          prefix="task"
          dueOnly
          restrictPast={false}
          today={civilToday(timezone)}
          start={null}
          due={due}
          disabled={pending}
          onChange={(_, value) => setDue(value)}
          beside={estimateField}
        />
      )}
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
