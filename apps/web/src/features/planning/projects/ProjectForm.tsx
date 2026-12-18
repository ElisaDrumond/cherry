import { useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../../shared/ui/Button";
import { ColorPicker } from "../../../shared/ui/ColorPicker";
import type { Area } from "../areas-api";
import {
  isPriority,
  PRIORITY_LABELS,
  PROJECT_STATUSES,
  STATUS_LABELS,
} from "./projects-api";
import type { Project, ProjectFields, ProjectStatus } from "./projects-api";

import { ProjectPeriodFields } from "./ProjectPeriodFields";

export function ProjectForm({
  project,
  areas,
  pending,
  error,
  onSave,
  onCancel,
}: {
  project?: Project;
  areas: Area[];
  pending: boolean;
  error: string;
  onSave: (fields: ProjectFields) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(project?.title ?? "");
  const [areaId, setAreaId] = useState(project?.areaId ?? "");
  const [objective, setObjective] = useState(project?.objective ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [priority, setPriority] = useState(project?.priority ?? "");
  const [status, setStatus] = useState<ProjectStatus>(
    project?.status ?? "ACTIVE",
  );
  const [color, setColor] = useState(project?.color ?? "");
  const [start, setStart] = useState(project?.startDate ?? null);
  const [due, setDue] = useState(project?.dueDate ?? null);
  const [localError, setLocalError] = useState("");
  const selectedArea = areas.find((area) => area.id === areaId);
  const statusOptions = project
    ? project.status === "ARCHIVED"
      ? ["ARCHIVED" as const]
      : PROJECT_STATUSES.filter((value) => value !== "ARCHIVED")
    : (["PLANNED", "ACTIVE"] as const);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const startDate = start;
    const dueDate = due;
    if (
      startDate &&
      dueDate &&
      (startDate.length === 7 ? `${startDate}-01` : startDate) >
        (dueDate.length === 7 ? `${dueDate}-31` : dueDate)
    ) {
      setLocalError("O início previsto não pode ser posterior ao término.");
      return;
    }
    setLocalError("");
    onSave({
      title: name.trim(),
      areaId: areaId || null,
      objective: objective.trim() || null,
      description: description.trim() || null,
      color: color || null,
      ...(priority === ""
        ? { priority: null }
        : isPriority(priority)
          ? { priority }
          : {}),
      startDate,
      dueDate,
      status,
    });
  }

  return (
    <form className="cherry-area-form" onSubmit={submit}>
      {(error || localError) && (
        <p role="alert" className="cherry-feedback cherry-feedback--error">
          {localError || error}
        </p>
      )}
      <label htmlFor="project-name">Nome</label>
      <input
        data-dialog-initial-focus
        id="project-name"
        className="cherry-input"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Ex.: Aprender inglês"
        maxLength={120}
        required
        disabled={pending}
      />
      <div className="cherry-project-form-grid">
        <div className="cherry-area-field">
          <label htmlFor="project-area">Área (opcional)</label>
          <select
            id="project-area"
            className="cherry-input"
            value={areaId}
            disabled={pending}
            onChange={(event) => setAreaId(event.target.value)}
          >
            <option value="">Sem área</option>
            {areas
              .filter((area) => !area.archivedAt || area.id === project?.areaId)
              .map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name}
                  {area.archivedAt ? " (arquivada)" : ""}
                </option>
              ))}
          </select>
        </div>
        <div className="cherry-area-field">
          <label htmlFor="project-status">Status</label>
          <select
            id="project-status"
            className="cherry-input"
            value={status}
            disabled={pending || project?.status === "ARCHIVED"}
            onChange={(event) => setStatus(event.target.value as ProjectStatus)}
          >
            {statusOptions.map((value) => (
              <option key={value} value={value}>
                {STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <label htmlFor="project-objective">Objetivo (opcional)</label>
      <textarea
        id="project-objective"
        className="cherry-input"
        rows={2}
        maxLength={2000}
        value={objective}
        onChange={(event) => setObjective(event.target.value)}
        disabled={pending}
        placeholder="O que você deseja alcançar?"
      />
      <label htmlFor="project-description">Descrição (opcional)</label>
      <textarea
        id="project-description"
        className="cherry-input"
        rows={2}
        maxLength={10000}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        disabled={pending}
      />
      <ProjectPeriodFields
        start={start}
        due={due}
        disabled={pending}
        onChange={(field, value) =>
          field === "start" ? setStart(value) : setDue(value)
        }
      />
      <div className="cherry-area-field">
        <label htmlFor="project-priority">Prioridade (opcional)</label>
        <select
          id="project-priority"
          className="cherry-input"
          value={priority}
          onChange={(event) => setPriority(event.target.value)}
          disabled={pending}
        >
          <option value="">Sem prioridade</option>
          {priority && !isPriority(priority) && (
            <option value={priority}>Valor anterior ({priority})</option>
          )}
          {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <ColorPicker
        prefix="project"
        legend="Escolher cor do projeto"
        color={color}
        emptyLabel={selectedArea ? "Herdar da área" : "Sem cor própria"}
        emptyColor={selectedArea?.color}
        disabled={pending}
        onChange={setColor}
      />
      <div className="cherry-modal-actions">
        <Button variant="secondary" disabled={pending} onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" busy={pending} disabled={!name.trim()}>
          Salvar projeto
        </Button>
      </div>
    </form>
  );
}
