import { Prisma } from "../../generated/prisma/client";
import { formatCivilBoundary } from "../projects/project-contract";

export const SINGLE = "single";

export const occurrenceSelect = {
  id: true,
  status: true,
  plannedDate: true,
  dueDate: true,
  completedAt: true,
  version: true,
  checklist: { where: { isDone: true }, select: { checklistItemId: true } },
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
  recurrence: {
    select: {
      frequency: true,
      interval: true,
      weekdays: true,
      monthDay: true,
      startDate: true,
      endDate: true,
      timezone: true,
    },
  },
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
  const { recurrence } = row;
  return {
    ...row,
    dueDate: day(row.dueDate),
    recurrence: recurrence && {
      ...recurrence,
      startDate: day(recurrence.startDate),
      endDate: day(recurrence.endDate),
    },
  };
}

// Items belong to the task; their marks belong to each occurrence.
export function occurrenceDto(
  row: OccurrenceRow,
  items: TaskFieldsRow["checklist"],
) {
  const done = new Set(row.checklist.map((state) => state.checklistItemId));
  return {
    ...row,
    plannedDate: day(row.plannedDate),
    dueDate: day(row.dueDate),
    checklist: items.map(({ id }) => ({ id, isDone: done.has(id) })),
  };
}
