import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../database/prisma.service";
import {
  day,
  occurrenceDto,
  occurrenceSelect,
  taskFieldsDto,
  taskFieldsSelect,
} from "../tasks/task-dto";
import { TasksService } from "../tasks/tasks.service";
import {
  generateOccurrences,
  hasMissingOccurrences,
} from "../recurrence/series";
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
  task: { select: taskFieldsSelect },
} satisfies Prisma.TaskOccurrenceSelect;
type ItemRow = Prisma.TaskOccurrenceGetPayload<{ select: typeof itemSelect }>;

function dto(row: ItemRow) {
  const { task, ...occurrence } = row;
  return {
    ...occurrenceDto(occurrence, task.checklist),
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

  // Reading a list is what keeps its series up to date; there is no worker.
  private async catchUp(ownerId: string, actionPlanId: string | null) {
    const scope = { actionPlanId };
    if (!(await hasMissingOccurrences(this.prisma, ownerId, scope))) return;
    await this.prisma.$transaction(async (tx) => {
      await this.tasks.lockOwner(tx, ownerId);
      await generateOccurrences(tx, ownerId, scope);
    });
  }

  // Open work shows one date per series, the oldest still open; finished work
  // lists every date. Any date stays reachable by its own id.
  private pageRows(ownerId: string, query: OccurrenceQuery) {
    const { actionPlanId, state, status, limit, after } = query;
    const isOpen = Prisma.sql`status IN ('TODO', 'IN_PROGRESS')`;
    const oneDate =
      status !== "all" && isClosed(status)
        ? Prisma.empty
        : Prisma.sql`
          ORDER BY ${isOpen} DESC,
            CASE WHEN ${isOpen} THEN "recurrenceKey" END ASC,
            "recurrenceKey" DESC
          LIMIT 1`;
    const byStatus =
      status === "all"
        ? Prisma.empty
        : Prisma.sql`AND status = ${status}::"OccurrenceStatus"`;
    const byPlan =
      actionPlanId === null
        ? Prisma.sql`t."actionPlanId" IS NULL`
        : Prisma.sql`t."actionPlanId" = ${actionPlanId}::uuid`;
    const byState = {
      all: Prisma.empty,
      active: Prisma.sql`AND t."archivedAt" IS NULL`,
      archived: Prisma.sql`AND t."archivedAt" IS NOT NULL`,
    }[state];
    const fromCursor = after
      ? Prisma.sql`AND (t."createdAt", t.id, o."recurrenceKey")
          < (${after.createdAt}::timestamptz, ${after.id}::uuid, ${after.key})`
      : Prisma.empty;
    return this.prisma.$queryRaw<
      { id: string; taskId: string; createdAt: Date; key: string }[]
    >`
      SELECT o.id, t.id AS "taskId", t."createdAt", o."recurrenceKey" AS key
      FROM "Task" t
      CROSS JOIN LATERAL (
        SELECT id, "recurrenceKey"
        FROM "TaskOccurrence"
        WHERE "ownerId" = t."ownerId" AND "taskId" = t.id ${byStatus}
        ${oneDate}
      ) o
      WHERE t."ownerId" = ${ownerId}::uuid AND ${byPlan} ${byState} ${fromCursor}
      ORDER BY t."createdAt" DESC, t.id DESC, o."recurrenceKey" DESC
      LIMIT ${limit + 1}`;
  }

  async list(ownerId: string, query: OccurrenceQuery) {
    const { actionPlanId, state, status, limit, after } = query;
    await this.tasks.requireParent(this.prisma, ownerId, actionPlanId, false);
    if (state !== "archived" && !after)
      await this.catchUp(ownerId, actionPlanId);
    const rows = await this.pageRows(ownerId, query);
    const page = rows.slice(0, limit);
    const found = await this.prisma.taskOccurrence.findMany({
      where: { ownerId, id: { in: page.map(({ id }) => id) } },
      select: itemSelect,
    });
    const items = new Map(found.map((row) => [row.id, dto(row)]));
    const last = page.at(-1);
    return {
      items: page.flatMap(({ id }) => items.get(id) ?? []),
      nextCursor:
        rows.length > limit && last
          ? encodeOccurrenceCursor(status, {
              actionPlanId,
              state,
              createdAt: last.createdAt.toISOString(),
              id: last.taskId,
              key: last.key,
            })
          : null,
    };
  }

  // The date beside this one, so each can be opened on its own.
  private async neighbor(
    ownerId: string,
    taskId: string,
    date: Date | null,
    side: "previous" | "next",
  ) {
    if (!date) return null;
    const row = await this.prisma.taskOccurrence.findFirst({
      where: {
        ownerId,
        taskId,
        plannedDate: side === "next" ? { gt: date } : { lt: date },
      },
      orderBy: { plannedDate: side === "next" ? "asc" : "desc" },
      select: { id: true, plannedDate: true },
    });
    return row && { id: row.id, plannedDate: day(row.plannedDate) };
  }

  async get(ownerId: string, id: string) {
    const row = await this.require(this.prisma, ownerId, id);
    const { plannedDate, task } = row;
    return {
      ...dto(row),
      previous: await this.neighbor(ownerId, task.id, plannedDate, "previous"),
      next: await this.neighbor(ownerId, task.id, plannedDate, "next"),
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
