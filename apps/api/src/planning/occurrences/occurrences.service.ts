import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../database/prisma.service";
import {
  occurrenceDto,
  occurrenceSelect,
  taskFieldsDto,
  taskFieldsSelect,
} from "../tasks/task-dto";
import { TasksService } from "../tasks/tasks.service";
import {
  canTransition,
  encodeOccurrenceCursor,
  isClosed,
} from "./occurrence-contract";
import type {
  ChecklistMark,
  OccurrencePatch,
  OccurrenceQuery,
} from "./occurrence-contract";

const itemSelect = {
  ...occurrenceSelect,
  createdAt: true,
  task: { select: taskFieldsSelect },
} satisfies Prisma.TaskOccurrenceSelect;
type ItemRow = Prisma.TaskOccurrenceGetPayload<{ select: typeof itemSelect }>;

function dto(row: ItemRow) {
  const { id, status, dueDate, completedAt, version, checklist, task } = row;
  return {
    ...occurrenceDto(
      { id, status, dueDate, completedAt, version, checklist },
      task.checklist,
    ),
    task: taskFieldsDto(task),
  };
}

@Injectable()
export class OccurrencesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasks: TasksService,
  ) {}

  private async require(
    tx: Prisma.TransactionClient,
    ownerId: string,
    id: string,
  ) {
    const row = await tx.taskOccurrence.findFirst({
      where: { ownerId, id },
      select: itemSelect,
    });
    if (!row) throw new NotFoundException();
    return row;
  }

  private async requireWritable(
    tx: Prisma.TransactionClient,
    ownerId: string,
    id: string,
    version: number,
  ) {
    await this.tasks.lockOwner(tx, ownerId);
    const current = await this.require(tx, ownerId, id);
    await this.tasks.requireParent(
      tx,
      ownerId,
      current.task.actionPlanId,
      true,
    );
    if (current.task.archivedAt)
      throw new ConflictException("A tarefa está arquivada.");
    if (current.version !== version) throw new ConflictException();
    return current;
  }

  async list(ownerId: string, query: OccurrenceQuery) {
    const { actionPlanId, state, status, limit, after } = query;
    await this.tasks.requireParent(this.prisma, ownerId, actionPlanId, false);
    const rows = await this.prisma.taskOccurrence.findMany({
      where: {
        ownerId,
        ...(status === "all" ? {} : { status }),
        task: {
          actionPlanId,
          ...(state === "all"
            ? {}
            : { archivedAt: state === "active" ? null : { not: null } }),
        },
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
      select: itemSelect,
    });
    const items = rows.slice(0, limit);
    const last = items.at(-1);
    return {
      items: items.map(dto),
      nextCursor:
        rows.length > limit && last
          ? encodeOccurrenceCursor(status, {
              actionPlanId,
              state,
              createdAt: last.createdAt.toISOString(),
              id: last.id,
            })
          : null,
    };
  }

  async get(ownerId: string, id: string) {
    const row = await this.require(this.prisma, ownerId, id);
    return {
      ...dto(row),
      futureSessions: await this.tasks.futureSessions(this.prisma, ownerId, {
        id,
      }),
    };
  }

  patch(ownerId: string, id: string, input: OccurrencePatch) {
    const { version, status, expectedFutureSessions } = input;
    return this.prisma.$transaction(async (tx) => {
      const current = await this.requireWritable(tx, ownerId, id, version);
      if (!canTransition(current.status, status))
        throw new ConflictException("INVALID_OCCURRENCE_TRANSITION");
      if (isClosed(status)) {
        const impact = await this.tasks.futureSessions(tx, ownerId, { id });
        if (
          (impact > 0 || expectedFutureSessions !== undefined) &&
          expectedFutureSessions !== impact
        )
          throw new ConflictException();
      }
      const occurredAt = new Date();
      const changed = await tx.taskOccurrence.updateMany({
        where: { ownerId, id, version },
        data: {
          status,
          completedAt: status === "DONE" ? occurredAt : null,
          version: { increment: 1 },
        },
      });
      if (changed.count !== 1) throw new ConflictException();
      await tx.occurrenceTransition.create({
        data: {
          ownerId,
          occurrenceId: id,
          fromStatus: current.status,
          toStatus: status,
          occurredAt,
        },
      });
      return dto(await this.require(tx, ownerId, id));
    });
  }

  // Marks share the occurrence version and never change its status.
  mark(ownerId: string, id: string, itemId: string, input: ChecklistMark) {
    const { version, isDone } = input;
    return this.prisma.$transaction(async (tx) => {
      const current = await this.requireWritable(tx, ownerId, id, version);
      const { id: taskId, checklist } = current.task;
      if (!checklist.some((item) => item.id === itemId))
        throw new NotFoundException();
      if (isClosed(current.status))
        throw new ConflictException("OCCURRENCE_CLOSED");
      const changed = await tx.taskOccurrence.updateMany({
        where: { ownerId, id, version },
        data: { version: { increment: 1 } },
      });
      if (changed.count !== 1) throw new ConflictException();
      await tx.checklistItemState.upsert({
        where: {
          occurrenceId_checklistItemId: {
            occurrenceId: id,
            checklistItemId: itemId,
          },
        },
        create: {
          ownerId,
          taskId,
          occurrenceId: id,
          checklistItemId: itemId,
          isDone,
        },
        update: { isDone, version: { increment: 1 } },
      });
      return dto(await this.require(tx, ownerId, id));
    });
  }
}
