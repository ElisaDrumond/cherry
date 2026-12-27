import { useState } from "react";
import { colorName } from "../../../shared/ui/color-palette";
import { ColorPicker } from "../../../shared/ui/ColorPicker";
import { FormDialog } from "../../../shared/ui/FormDialog";
import { OptionChips } from "../../../shared/ui/OptionChips";
import { useDirty } from "../../../shared/ui/useDirty";
import type { Area } from "../areas-api";
import { civilToday, isSelectableStart } from "./civil-calendar";
import { ProjectPeriodFields } from "./ProjectPeriodFields";
import { PriorityChips } from "./ProjectPriority";
import {
  formatProjectDate,
  isPriority,
  PRIORITY_LABELS,
  STATUS_LABELS,
  statusChoices,
} from "./projects-api";
import type { Project, ProjectDetail, ProjectFields } from "./projects-api";
import { StatusChips } from "./StatusChips";
import type { SaveResult } from "../edit-conflict";
import { useEditConflict } from "../useEditConflict";
import type { FieldView } from "../useEditConflict";

const views = (areas: Area[]): FieldView<ProjectFields>[] => [
  { key: "title", label: "Nome", show: ({ title }) => title },
  {
    key: "areaId",
    label: "Área",
    show: ({ areaId }) =>
      areaId
        ? (areas.find(({ id }) => id === areaId)?.name ?? "Outra área")
        : "Sem área",
  },
  {
    key: "status",
    label: "Status",
    show: ({ status }) => STATUS_LABELS[status],
  },
  {
    key: "objective",
    label: "Objetivo",
    show: ({ objective }) => objective ?? "Sem objetivo",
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
    key: "color",
    label: "Cor",
    show: ({ color }) => (color ? colorName(color) : "Sem cor própria"),
  },
];

const toFields = (project: Project): ProjectFields => ({
  title: project.title,
  areaId: project.areaId,
  objective: project.objective,
  description: project.description,
  color: project.color,
  ...(project.priority === null
    ? { priority: null }
    : isPriority(project.priority)
      ? { priority: project.priority }
      : {}),
  startDate: project.startDate,
  dueDate: project.dueDate,
  status: project.status,
});

export function ProjectForm({
  timezone,
  project,
  areas,
  pending,
  error,
  onSave,
  onUseLatest,
  onCancel,
}: {
  timezone: string;
  project?: ProjectDetail;
  areas: Area[];
  pending: boolean;
  error: string;
  onSave: (
    fields: ProjectFields,
    project?: ProjectDetail,
  ) => Promise<SaveResult<ProjectDetail>>;
  onUseLatest: (project: ProjectDetail) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(project?.title ?? "");
  const [areaId, setAreaId] = useState(project?.areaId ?? "");
  const [objective, setObjective] = useState(project?.objective ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [priority, setPriority] = useState(project?.priority ?? "");
  const [status, setStatus] = useState(project?.status ?? "ACTIVE");
  const [color, setColor] = useState(project?.color ?? "");
  const [startDate, setStart] = useState(project?.startDate ?? null);
  const [dueDate, setDue] = useState(project?.dueDate ?? null);
  const [localError, setLocalError] = useState("");
  const selectedArea = areas.find((area) => area.id === areaId);
  const fields: ProjectFields = {
    title: name.trim(),
    areaId: areaId || null,
    objective: objective.trim() || null,
    description: description.trim() || null,
    color: color || null,
    // An old value outside the list is left as it is.
    ...(priority === ""
      ? { priority: null }
      : isPriority(priority)
        ? { priority }
        : {}),
    startDate,
    dueDate,
    status,
  };
  const conflict = useEditConflict({
    noun: "Este projeto",
    record: project,
    fields,
    toFields,
    views: views(areas),
    pending,
    onSave,
    onUseLatest,
    onClose: onCancel,
  });

  function submit() {
    if (
      startDate &&
      startDate !== project?.startDate &&
      !isSelectableStart(startDate, civilToday(timezone))
    ) {
      setLocalError("O início previsto não pode ser anterior a hoje.");
      return;
    }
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
    conflict.submit();
  }

  return (
    <FormDialog
      title={project ? "Editar projeto" : "Novo projeto"}
      titleId="project-form-title"
      dirty={useDirty(fields)}
      pending={pending}
      canSubmit={fields.title !== ""}
      submitLabel="Salvar projeto"
      error={localError || error}
      notice={conflict.notice}
      onSubmit={submit}
      onClose={onCancel}
    >
      <div>
        <label className="cherry-label" htmlFor="project-name">
          Nome (obrigatório)
        </label>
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
      </div>
      <OptionChips
        legend="Área"
        name="project-area"
        value={areaId}
        disabled={pending}
        options={[
          { value: "", label: "Sem área" },
          ...areas
            .filter((area) => !area.archivedAt || area.id === project?.areaId)
            .map((area) => ({
              value: area.id,
              label: `${area.name}${area.archivedAt ? " (arquivada)" : ""}`,
              mark: (
                <span
                  aria-hidden="true"
                  className="cherry-area-marker"
                  style={{ backgroundColor: area.color ?? undefined }}
                />
              ),
            })),
        ]}
        onChange={setAreaId}
      />
      <StatusChips
        name="project-status"
        statuses={statusChoices(project?.status)}
        value={status}
        disabled={pending || project?.status === "ARCHIVED"}
        onChange={setStatus}
      />
      <div>
        <label className="cherry-label" htmlFor="project-objective">
          Objetivo
        </label>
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
      </div>
      <div>
        <label className="cherry-label" htmlFor="project-description">
          Descrição
        </label>
        <textarea
          id="project-description"
          className="cherry-input"
          rows={2}
          maxLength={10000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          disabled={pending}
        />
      </div>
      <ProjectPeriodFields
        today={civilToday(timezone)}
        start={startDate}
        due={dueDate}
        disabled={pending}
        onChange={(field, value) =>
          field === "start" ? setStart(value) : setDue(value)
        }
      />
      <PriorityChips
        prefix="project"
        value={priority}
        onChange={setPriority}
        disabled={pending}
      />
      <ColorPicker
        prefix="project"
        legend="Escolher cor do projeto"
        color={color}
        emptyLabel={selectedArea ? "Herdar da área" : "Sem cor própria"}
        emptyColor={selectedArea?.color}
        disabled={pending}
        onChange={setColor}
      />
    </FormDialog>
  );
}
