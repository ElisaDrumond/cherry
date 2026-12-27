import { formatProjectDate } from "../projects/projects-api";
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
    { status: "TODO", label: "Voltar para a fazer" },
    { status: "DONE", label: "Concluir" },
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

// Archiving hides a task; it never replaces the state of its occurrence.
export function taskStatusLabel(task: Task) {
  const status = task.occurrence
    ? OCCURRENCE_LABELS[task.occurrence.status]
    : null;
  if (!task.archivedAt) return status;
  return status ? `Arquivada · ${status}` : "Arquivada";
}

export function completionLabel(task: Task, timeZone: string) {
  if (!task.occurrence?.completedAt) return null;
  const date = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone,
  }).format(new Date(task.occurrence.completedAt));
  return `Concluída em ${date}`;
}

export function taskSummary(task: Task) {
  const items = task.checklist.length;
  return [
    task.dueDate ? `Prazo: ${formatProjectDate(task.dueDate)}` : "Sem prazo",
    task.estimateMinutes ? `${task.estimateMinutes} min` : null,
    items ? `Checklist: ${items} ${items === 1 ? "item" : "itens"}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
