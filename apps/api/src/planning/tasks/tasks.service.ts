import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../database/prisma.service";
import {
  generateOccurrences,
  pauseSeries,
  resumeSeries,
} from "../recurrence/series";
import { encodeTaskCursor } from "./task-contract";
import type {
  ChecklistInput,
  TaskCreate,
  TaskPatch,
  TaskQuery,
} from "./task-contract";
import {
  SINGLE,
  day,
  occurrenceDto,
  occurrenceSelect,
  taskFieldsDto,
  taskFieldsSelect,
} from "./task-dto";

const taskSelect = {
  ...taskFieldsSelect,
  occurrences: {
    where: { recurrenceKey: SINGLE },
    select: occurrenceSelect,
  },
} satisfies Prisma.TaskSelect;
type TaskRow = Prisma.TaskGetPayload<{ select: typeof taskSelect }>;

function dto({ occurrences, ...fields }: TaskRow) {
  const occurrence = occurrences[0];
  return {
    ...taskFieldsDto(fields),
    occurrence: occurrence ? occurrenceDto(occurrence, fields.checklist) : null,
  };
}

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  // Match projects/plans: archiving or deleting a parent cannot race a task write.
  async lockOwner(tx: Prisma.TransactionClient, ownerId: string) {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${ownerId}::uuid FOR NO KEY UPDATE`;
  }

  async requireParent(
    tx: Prisma.TransactionClient,
    ownerId: string,
    actionPlanId: string | null,
    writing: boolean,
  ) {
    if (actionPlanId === null) return;
    const plan = await tx.actionPlan.findFirst({
      where: { ownerId, id: actionPlanId },
      select: { status: true, project: { select: { status: true } } },
    });
    if (!plan) throw new NotFoundException();
    if (
      writing &&
      (plan.status === "ARCHIVED" || plan.project.status === "ARCHIVED")
    )
      throw new ConflictException("O plano ou o projeto está arquivado.");
  }

  private async requireTask(
    tx: Prisma.TransactionClient,
    ownerId: string,
    id: string,
  ) {
    const row = await tx.task.findFirst({
      where: { ownerId, id },
      select: taskSelect,
    });
    if (!row) throw new NotFoundException();
    return row;
  }

  futureSessions(
    tx: Prisma.TransactionClient,
    ownerId: string,
    occurrence: Prisma.TaskOccurrenceWhereInput,
  ) {
    return tx.session.count({
      where: {
        ownerId,
        status: "SCHEDULED",
        endAt: { gt: new Date() },
        occurrence,
      },
    });
  }

  private async writeChecklist(
    tx: Prisma.TransactionClient,
    ownerId: string,
    taskId: string,
    current: TaskRow["checklist"],
    input: ChecklistInput[],
  ) {
    const existing = new Map(current.map((item) => [item.id, item]));
    const kept = new Set(input.flatMap(({ id }) => (id ? [id] : [])));
    if ([...kept].some((id) => !existing.has(id)))
      throw new NotFoundException();
    const removed = current.map(({ id }) => id).filter((id) => !kept.has(id));
    if (removed.length > 0) {
      const states = {
        ownerId,
        taskId,
        checklistItemId: { in: removed },
      };
      const done = await tx.checklistItemState.count({
        where: { ...states, isDone: true },
      });
      if (done > 0) throw new ConflictException("CHECKLIST_ITEM_HAS_HISTORY");
      await tx.checklistItemState.deleteMany({ where: states });
      await tx.checklistItem.deleteMany({
        where: { ownerId, taskId, id: { in: removed } },
      });
    }
    for (const [position, { id, label }] of input.entries()) {
      const item = id ? existing.get(id) : undefined;
      if (!item)
        await tx.checklistItem.create({
          data: { ownerId, taskId, label, position },
        });
      else if (item.label !== label || item.position !== position)
        await tx.checklistItem.updateMany({
          where: { ownerId, taskId, id: item.id },
          data: { label, position, version: { increment: 1 } },
        });
    }
  }

  async list(ownerId: string, query: TaskQuery) {
    const { actionPlanId, state, limit, after } = query;
    await this.requireParent(this.prisma, ownerId, actionPlanId, false);
    const rows = await this.prisma.task.findMany({
      where: {
        ownerId,
        actionPlanId,
        ...(state === "all"
          ? {}
          : { archivedAt: state === "active" ? null : { not: null } }),
        ...(after
          ? {
              OR: [
                { createdAt: { lt: new Date(after.createdAt) } },
                { createdAt: new Date(after.createdAt), id: { lt: after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      select: taskSelect,
    });
    const items = rows.slice(0, limit);
    const last = items.at(-1);
    return {
      items: items.map(dto),
      nextCursor:
        rows.length > limit && last
          ? encodeTaskCursor({
              actionPlanId,
              state,
              createdAt: last.createdAt.toISOString(),
              id: last.id,
            })
          : null,
    };
  }

  create(ownerId: string, input: TaskCreate) {
    const { checklist = [], recurrence, ...fields } = input;
    return this.prisma.$transaction(async (tx) => {
      await this.lockOwner(tx, ownerId);
      await this.requireParent(tx, ownerId, input.actionPlanId, true);
      const { id } = await tx.task.create({
        data: { ...fields, ownerId },
        select: { id: true },
      });
      if (recurrence) {
        await tx.recurrenceRule.create({
          data: { ...recurrence, ownerId, taskId: id },
        });
        await generateOccurrences(tx, ownerId, { id });
      } else
        await tx.taskOccurrence.create({
          data: {
            ownerId,
            taskId: id,
            recurrenceKey: SINGLE,
            dueDate: input.dueDate ?? null,
          },
        });
      await this.writeChecklist(tx, ownerId, id, [], checklist);
      return dto(await this.requireTask(tx, ownerId, id));
    });
  }

  async get(ownerId: string, id: string) {
    const row = await this.requireTask(this.prisma, ownerId, id);
    return {
      ...dto(row),
      futureSessions: await this.futureSessions(this.prisma, ownerId, {
        taskId: id,
      }),
    };
  }

  patch(ownerId: string, id: string, input: TaskPatch) {
    const { version, archived, expectedFutureSessions, checklist, ...fields } =
      input;
    return this.prisma.$transaction(async (tx) => {
      await this.lockOwner(tx, ownerId);
      const current = await this.requireTask(tx, ownerId, id);
      await this.requireParent(tx, ownerId, current.actionPlanId, true);
      if (current.version !== version) throw new ConflictException();
      if (current.recurrence && fields.dueDate) throw new BadRequestException();
      if (archived && !current.archivedAt) {
        const impact = await this.futureSessions(tx, ownerId, { taskId: id });
        if (
          (impact > 0 || expectedFutureSessions !== undefined) &&
          expectedFutureSessions !== impact
        )
          throw new ConflictException();
      }
      const changed = await tx.task.updateMany({
        where: { ownerId, id, version },
        data: {
          ...fields,
          ...(archived === undefined
            ? {}
            : {
                archivedAt: archived
                  ? (current.archivedAt ?? new Date())
                  : null,
              }),
          version: { increment: 1 },
        },
      });
      if (changed.count !== 1) throw new ConflictException();
      if (archived && !current.archivedAt)
        await pauseSeries(tx, ownerId, { id });
      if (archived === false && current.archivedAt)
        await resumeSeries(tx, ownerId, { id });
      const occurrence = current.occurrences[0];
      // A finished occurrence keeps the due date it was finished with.
      if (
        fields.dueDate !== undefined &&
        occurrence &&
        (occurrence.status === "TODO" || occurrence.status === "IN_PROGRESS") &&
        day(occurrence.dueDate) !== day(fields.dueDate)
      )
        await tx.taskOccurrence.updateMany({
          where: { ownerId, id: occurrence.id },
          data: { dueDate: fields.dueDate, version: { increment: 1 } },
        });
      if (checklist)
        await this.writeChecklist(
          tx,
          ownerId,
          id,
          current.checklist,
          checklist,
        );
      return dto(await this.requireTask(tx, ownerId, id));
    });
  }
}
