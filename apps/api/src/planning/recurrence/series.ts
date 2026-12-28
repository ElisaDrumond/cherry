import type { Prisma } from "../../generated/prisma/client";
import { civilToday, formatCivilBoundary } from "../projects/project-contract";
import { HORIZON_DAYS, addDays, missingDates } from "./recurrence-dates";

// A long absence is recovered in bounded steps, oldest dates first; the next
// reading continues from the last date stored in the rule.
const MAX_RULES = 100;
const MAX_DATES_PER_RULE = 400;
const MAX_DATES = 1000;

function today(timezone: string, now: Date) {
  return new Date(`${civilToday(timezone, now)}T00:00:00.000Z`);
}

async function findMissing(
  tx: Prisma.TransactionClient,
  ownerId: string,
  task: Prisma.TaskWhereInput,
  now: Date,
) {
  const rules = await tx.recurrenceRule.findMany({
    where: {
      ownerId,
      task,
      pausedOn: null,
      AND: [
        {
          OR: [
            { generatedThrough: null },
            // One extra day covers the time zones ahead of UTC.
            { generatedThrough: { lt: addDays(now, HORIZON_DAYS + 1) } },
          ],
        },
        {
          OR: [
            { generatedThrough: null },
            { endDate: null },
            { generatedThrough: { lt: tx.recurrenceRule.fields.endDate } },
          ],
        },
      ],
    },
    orderBy: [
      { generatedThrough: { sort: "asc", nulls: "first" } },
      { id: "asc" },
    ],
    take: MAX_RULES,
  });
  let budget = MAX_DATES;
  return rules.flatMap((rule) => {
    const missing = missingDates(
      rule,
      today(rule.timezone, now),
      Math.min(budget, MAX_DATES_PER_RULE),
    );
    if (!missing) return [];
    budget -= missing.dates.length;
    return [{ rule, ...missing }];
  });
}

export async function hasMissingOccurrences(
  tx: Prisma.TransactionClient,
  ownerId: string,
  task: Prisma.TaskWhereInput,
  now = new Date(),
) {
  return (await findMissing(tx, ownerId, task, now)).length > 0;
}

/**
 * Creates the occurrences still missing from the series in a scope. The caller
 * holds the owner lock; the unique key also refuses a repeated date.
 */
export async function generateOccurrences(
  tx: Prisma.TransactionClient,
  ownerId: string,
  task: Prisma.TaskWhereInput,
  now = new Date(),
) {
  const missing = await findMissing(tx, ownerId, task, now);
  await tx.taskOccurrence.createMany({
    data: missing.flatMap(({ rule, dates }) =>
      dates.map((date) => ({
        ownerId,
        taskId: rule.taskId,
        recurrenceKey: formatCivilBoundary(date, "DAY") ?? "",
        plannedDate: date,
        dueDate: date,
      })),
    ),
    skipDuplicates: true,
  });
  for (const { rule, through } of missing)
    await tx.recurrenceRule.updateMany({
      where: { ownerId, id: rule.id },
      data: { generatedThrough: through },
    });
}

/** Archiving a task or one of its parents stops its series on that day. */
export async function pauseSeries(
  tx: Prisma.TransactionClient,
  ownerId: string,
  task: Prisma.TaskWhereInput,
  now = new Date(),
) {
  const where = { ownerId, task, pausedOn: null };
  const zones = await tx.recurrenceRule.findMany({
    where,
    distinct: ["timezone"],
    select: { timezone: true },
  });
  for (const { timezone } of zones)
    await tx.recurrenceRule.updateMany({
      where: { ...where, timezone },
      data: { pausedOn: today(timezone, now) },
    });
}

/**
 * Restoring continues from today. Dates generated in advance that fell inside
 * the archived period are removed only if nobody ever touched them.
 */
export async function resumeSeries(
  tx: Prisma.TransactionClient,
  ownerId: string,
  task: Prisma.TaskWhereInput,
  now = new Date(),
) {
  const rules = await tx.recurrenceRule.findMany({
    where: {
      ownerId,
      pausedOn: { not: null },
      // The series stays paused while anything above it is archived.
      task: {
        AND: [
          task,
          { archivedAt: null },
          {
            OR: [
              { actionPlanId: null },
              {
                actionPlan: {
                  status: { not: "ARCHIVED" },
                  project: { status: { not: "ARCHIVED" } },
                },
              },
            ],
          },
        ],
      },
    },
    select: { taskId: true, timezone: true, pausedOn: true },
  });
  // Tasks archived together share the same dates.
  const groups = new Map<
    string,
    { from: Date; until: Date; taskIds: string[] }
  >();
  for (const { taskId, timezone, pausedOn } of rules) {
    if (!pausedOn) continue;
    const until = today(timezone, now);
    const key = `${pausedOn.getTime()}:${until.getTime()}`;
    const group = groups.get(key) ?? { from: pausedOn, until, taskIds: [] };
    group.taskIds.push(taskId);
    groups.set(key, group);
  }
  for (const { from, until, taskIds } of groups.values()) {
    const where = { ownerId, taskId: { in: taskIds } };
    const yesterday = addDays(until, -1);
    await tx.taskOccurrence.deleteMany({
      where: {
        ...where,
        plannedDate: { gt: from, lt: until },
        status: "TODO",
        version: 1,
        sessions: { none: {} },
        checklist: { none: {} },
        transitions: { none: {} },
      },
    });
    await tx.recurrenceRule.updateMany({
      where: {
        ...where,
        OR: [
          { generatedThrough: null },
          { generatedThrough: { lt: yesterday } },
        ],
      },
      data: { generatedThrough: yesterday },
    });
    await tx.recurrenceRule.updateMany({ where, data: { pausedOn: null } });
  }
}
