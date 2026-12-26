import { formatProjectDate } from "../projects/projects-api";
import type { OccurrenceStatus, Task } from "./tasks-api";

const OCCURRENCE_LABELS: Record<OccurrenceStatus, string> = {
  TODO: "A fazer",
  IN_PROGRESS: "Em andamento",
  DONE: "Concluída",
  CANCELLED: "Cancelada",
};

export function taskStatusLabel(task: Task) {
  if (task.archivedAt) return "Arquivada";
  return task.occurrence ? OCCURRENCE_LABELS[task.occurrence.status] : null;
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
