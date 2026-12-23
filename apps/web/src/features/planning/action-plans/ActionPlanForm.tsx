import { useCallback, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../../shared/ui/Button";
import { Snackbar } from "../../../shared/ui/Snackbar";
import { ProjectPeriodFields } from "../projects/ProjectPeriodFields";
import { civilToday } from "../projects/civil-calendar";
import { PROJECT_STATUSES, STATUS_LABELS } from "../projects/projects-api";
import type { ProjectStatus } from "../projects/projects-api";
import type { ActionPlan, ActionPlanFields } from "./action-plans-api";

export function ActionPlanForm({
  plan,
  timezone,
  pending,
  error,
  onDismissError,
  onSave,
  onCancel,
}: {
  plan?: ActionPlan;
  timezone: string;
  pending: boolean;
  error: string;
  onDismissError: () => void;
  onSave: (fields: ActionPlanFields) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(plan?.title ?? "");
  const [description, setDescription] = useState(plan?.description ?? "");
  const [status, setStatus] = useState<ProjectStatus>(plan?.status ?? "ACTIVE");
  const [start, setStart] = useState(plan?.startDate ?? null);
  const [due, setDue] = useState(plan?.dueDate ?? null);
  const [localError, setLocalError] = useState("");
  const dismissError = useCallback(() => {
    setLocalError("");
    onDismissError();
  }, [onDismissError]);
  const options = plan
    ? plan.status === "ARCHIVED"
      ? ["ARCHIVED" as const]
      : PROJECT_STATUSES.filter((value) => value !== "ARCHIVED")
    : (["PLANNED", "ACTIVE"] as const);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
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
    onSave({
      title: name.trim(),
      description: description.trim() || null,
      status,
      startDate: start,
      dueDate: due,
    });
  }
  return (
    <form className="cherry-area-form" onSubmit={submit}>
      <Snackbar
        tone="error"
        message={localError || error}
        onDismiss={dismissError}
      />
      <label htmlFor="plan-name">Nome</label>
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
      <label htmlFor="plan-status">Status</label>
      <select
        id="plan-status"
        className="cherry-input"
        value={status}
        disabled={pending || plan?.status === "ARCHIVED"}
        onChange={(event) => {
          const value = PROJECT_STATUSES.find(
            (value) => value === event.target.value,
          );
          if (value) setStatus(value);
        }}
      >
        {options.map((value) => (
          <option key={value} value={value}>
            {STATUS_LABELS[value]}
          </option>
        ))}
      </select>
      <label htmlFor="plan-description">Descrição (opcional)</label>
      <textarea
        id="plan-description"
        className="cherry-input"
        rows={3}
        maxLength={10000}
        value={description}
        disabled={pending}
        onChange={(event) => setDescription(event.target.value)}
      />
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
      <div className="cherry-modal-actions">
        <Button variant="secondary" disabled={pending} onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" busy={pending} disabled={!name.trim()}>
          Salvar plano
        </Button>
      </div>
    </form>
  );
}
