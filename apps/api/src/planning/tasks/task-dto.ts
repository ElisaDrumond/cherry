import { Prisma } from "../../generated/prisma/client";
import { formatCivilBoundary } from "../projects/project-contract";

export const SINGLE = "single";

export const occurrenceSelect = {
  id: true,
  status: true,
  dueDate: true,
  completedAt: true,
  version: true,
} satisfies Prisma.TaskOccurrenceSelect;

export const taskFieldsSelect = {
  id: true,
  actionPlanId: true,
  title: true,
  notes: true,
  dueDate: true,
  priority: true,
  estimateMinutes: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  version: true,
  checklist: {
    orderBy: [{ position: "asc" }, { id: "asc" }],
    select: { id: true, label: true, position: true },
  },
} satisfies Prisma.TaskSelect;

type OccurrenceRow = Prisma.TaskOccurrenceGetPayload<{
  select: typeof occurrenceSelect;
}>;
type TaskFieldsRow = Prisma.TaskGetPayload<{ select: typeof taskFieldsSelect }>;

export function day(date: Date | null) {
  return formatCivilBoundary(date, "DAY");
}

export function taskFieldsDto(row: TaskFieldsRow) {
  return { ...row, dueDate: day(row.dueDate) };
}

export function occurrenceDto(row: OccurrenceRow) {
  return { ...row, dueDate: day(row.dueDate) };
}
