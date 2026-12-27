import { formatShortDate } from "../projects/projects-api";
import type { OccurrenceStatus, Task } from "./tasks-api";

export const OCCURRENCE_LABELS: Record<OccurrenceStatus, string> = {
  TODO: "A fazer",
  IN_PROGRESS: "Em andamento",
  DONE: "Concluída",
  CANCELLED: "Cancelada",
};

type StatusAction = { status: OccurrenceStatus; label: string };

const STATUS_ACTIONS: Record<OccurrenceStatus, readonly StatusAction[]> = {
  TODO: [
    { status: "IN_PROGRESS", label: "Iniciar" },
    { status: "DONE", label: "Concluir" },
    { status: "CANCELLED", label: "Cancelar tarefa" },
  ],
  IN_PROGRESS: [
    { status: "DONE", label: "Concluir" },
    { status: "TODO", label: "Marcar como pendente" },
    { status: "CANCELLED", label: "Cancelar tarefa" },
  ],
  DONE: [
    { status: "TODO", label: "Reabrir" },
    { status: "IN_PROGRESS", label: "Reabrir em andamento" },
  ],
  CANCELLED: [{ status: "TODO", label: "Reabrir" }],
};

export function statusActions(status: OccurrenceStatus) {
  return STATUS_ACTIONS[status];
}

export function isOpenStatus(status: OccurrenceStatus) {
  return status === "TODO" || status === "IN_PROGRESS";
}

// Archiving hides a task; it never replaces the state of its occurrence.
export function taskStatusLabel(task: Task) {
  const status = task.occurrence
    ? OCCURRENCE_LABELS[task.occurrence.status]
    : null;
  if (!task.archivedAt) return status;
  return status ? `Arquivada, ${status}` : "Arquivada";
}

export function completionLabel(task: Task, timeZone: string) {
  if (!task.occurrence?.completedAt) return null;
  const completed = new Date(task.occurrence.completedAt);
  // en-CA writes the civil day as YYYY-MM-DD.
  const day = new Intl.DateTimeFormat("en-CA", { timeZone }).format(completed);
  const time = new Intl.DateTimeFormat("pt-BR", {
    timeStyle: "short",
    timeZone,
  }).format(completed);
  return `${formatShortDate(day)}, ${time}`;
}

export function dueLabel(task: Task) {
  return task.dueDate ? formatShortDate(task.dueDate) : "Sem prazo";
}

export function estimateLabel(minutes: number | null) {
  if (!minutes) return "";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} h`, rest && `${rest} min`]
    .filter(Boolean)
    .join(" ");
}

export function checklistLabel(task: Task) {
  const items = task.checklist.length;
  return items ? `${items} ${items === 1 ? "item" : "itens"}` : "";
}
