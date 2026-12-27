import { useState } from "react";
import { FormDialog } from "../../../shared/ui/FormDialog";
import { useDirty } from "../../../shared/ui/useDirty";
import { ProjectPeriodFields } from "../projects/ProjectPeriodFields";
import { StatusChips } from "../projects/StatusChips";
import { civilToday } from "../projects/civil-calendar";
import {
  formatProjectDate,
  STATUS_LABELS,
  statusChoices,
} from "../projects/projects-api";
import type { SaveResult } from "../edit-conflict";
import { useEditConflict } from "../useEditConflict";
import type { FieldView } from "../useEditConflict";
import type {
  ActionPlan,
  ActionPlanDetail,
  ActionPlanFields,
} from "./action-plans-api";

const VIEWS: FieldView<ActionPlanFields>[] = [
  { key: "title", label: "Nome", show: ({ title }) => title },
  {
    key: "status",
    label: "Status",
    show: ({ status }) => STATUS_LABELS[status],
  },
  {
    key: "description",
    label: "Descrição",
    show: ({ description }) => description ?? "Sem descrição",
  },
  {
    key: "startDate",
    label: "Início previsto",
    show: ({ startDate }) => formatProjectDate(startDate),
  },
  {
    key: "dueDate",
    label: "Término previsto",
    show: ({ dueDate }) => formatProjectDate(dueDate),
  },
];

const toFields = (plan: ActionPlan): ActionPlanFields => ({
  title: plan.title,
  description: plan.description,
  status: plan.status,
  startDate: plan.startDate,
  dueDate: plan.dueDate,
});

export function ActionPlanForm({
  plan,
  timezone,
  pending,
  error,
  onSave,
  onUseLatest,
  onCancel,
}: {
  plan?: ActionPlanDetail;
  timezone: string;
  pending: boolean;
  error: string;
  onSave: (
    fields: ActionPlanFields,
    plan?: ActionPlanDetail,
  ) => Promise<SaveResult<ActionPlanDetail>>;
  onUseLatest: (plan: ActionPlanDetail) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(plan?.title ?? "");
  const [description, setDescription] = useState(plan?.description ?? "");
  const [status, setStatus] = useState(plan?.status ?? "ACTIVE");
  const [start, setStart] = useState(plan?.startDate ?? null);
  const [due, setDue] = useState(plan?.dueDate ?? null);
  const [localError, setLocalError] = useState("");
  const fields: ActionPlanFields = {
    title: name.trim(),
    description: description.trim() || null,
    status,
    startDate: start,
    dueDate: due,
  };
  const conflict = useEditConflict({
    noun: "Este plano",
    record: plan,
    fields,
    toFields,
    views: VIEWS,
    pending,
    onSave,
    onUseLatest,
    onClose: onCancel,
  });

  function submit() {
    if (
      start &&
      due &&
      (start.length === 7 ? `${start}-01` : start) >
        (due.length === 7 ? `${due}-31` : due)
    ) {
      setLocalError("O início previsto não pode ser posterior ao término.");
      return;
    }
    setLocalError("");
    conflict.submit();
  }

  return (
    <FormDialog
      title={plan ? "Editar plano" : "Novo plano"}
      titleId="plan-form-title"
      dirty={useDirty(fields)}
      pending={pending}
      canSubmit={fields.title !== ""}
      submitLabel="Salvar plano"
      error={localError || error}
      notice={conflict.notice}
      onSubmit={submit}
      onClose={onCancel}
    >
      <div>
        <label className="cherry-label" htmlFor="plan-name">
          Nome (obrigatório)
        </label>
        <input
          data-dialog-initial-focus
          id="plan-name"
          className="cherry-input"
          required
          maxLength={120}
          value={name}
          disabled={pending}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <StatusChips
        name="plan-status"
        statuses={statusChoices(plan?.status)}
        value={status}
        disabled={pending || plan?.status === "ARCHIVED"}
        onChange={setStatus}
      />
      <div>
        <label className="cherry-label" htmlFor="plan-description">
          Descrição
        </label>
        <textarea
          id="plan-description"
          className="cherry-input"
          rows={3}
          maxLength={10000}
          value={description}
          disabled={pending}
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>
      <ProjectPeriodFields
        prefix="plan"
        restrictPast={false}
        today={civilToday(timezone)}
        start={start}
        due={due}
        disabled={pending}
        onChange={(field, value) =>
          field === "start" ? setStart(value) : setDue(value)
        }
      />
    </FormDialog>
  );
}
