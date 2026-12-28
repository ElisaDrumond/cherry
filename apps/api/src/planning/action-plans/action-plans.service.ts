import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "../../generated/prisma/client";
import { pauseSeries, resumeSeries } from "../recurrence/series";
import { PrismaService } from "../../database/prisma.service";
import {
  formatCivilBoundary,
  validatePeriod,
} from "../projects/project-contract";
import { encodeActionPlanCursor } from "./action-plan-contract";
import type {
  ActionPlanFields,
  ActionPlanMove,
  ActionPlanPatch,
  ActionPlanQuery,
} from "./action-plan-contract";

const planSelect = {
  id: true,
  projectId: true,
  title: true,
  description: true,
  startDate: true,
  startPrecision: true,
  dueDate: true,
  duePrecision: true,
  position: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  version: true,
} as const;
type PlanRow = Prisma.ActionPlanGetPayload<{ select: typeof planSelect }>;

function dto(row: PlanRow) {
  const { startDate, startPrecision, dueDate, duePrecision, ...fields } = row;
  return {
    ...fields,
    startDate: formatCivilBoundary(startDate, startPrecision),
    dueDate: formatCivilBoundary(dueDate, duePrecision),
  };
}

function writeFields(input: Partial<ActionPlanFields>) {
  const { startDate, dueDate, ...fields } = input;
  return {
    ...fields,
    ...(startDate === undefined
      ? {}
      : {
          startDate: startDate?.date ?? null,
          startPrecision: startDate?.precision ?? null,
        }),
    ...(dueDate === undefined
      ? {}
      : {
          dueDate: dueDate?.date ?? null,
          duePrecision: dueDate?.precision ?? null,
        }),
  };
}

@Injectable()
export class ActionPlansService {
  constructor(private readonly prisma: PrismaService) {}

  // Match projects/areas: a project delete/archive cannot race a plan write.
  private async lockOwner(tx: Prisma.TransactionClient, ownerId: string) {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${ownerId}::uuid FOR NO KEY UPDATE`;
  }

  private async requireProject(
    tx: Prisma.TransactionClient,
    ownerId: string,
    projectId: string,
    writing = false,
  ) {
    const project = await tx.project.findFirst({
      where: { ownerId, id: projectId },
      select: { status: true },
    });
    if (!project) throw new NotFoundException();
    if (writing && project.status === "ARCHIVED")
      throw new ConflictException("O projeto está arquivado.");
  }

  private async requirePlan(
    tx: Prisma.TransactionClient,
    ownerId: string,
    id: string,
  ) {
    const row = await tx.actionPlan.findFirst({
      where: { ownerId, id },
      select: planSelect,
    });
    if (!row) throw new NotFoundException();
    return row;
  }

  private futureSessions(
    tx: Prisma.TransactionClient,
    ownerId: string,
    id: string,
  ) {
    return tx.session.count({
      where: {
        ownerId,
        status: "SCHEDULED",
        endAt: { gt: new Date() },
        occurrence: { task: { actionPlanId: id } },
      },
    });
  }

  private async writeOrder(
    tx: Prisma.TransactionClient,
    ownerId: string,
    projectId: string,
    rows: { id: string; position: number; version: number }[],
  ) {
    for (const [position, row] of rows.entries()) {
      if (row.position === position) continue;
      const changed = await tx.actionPlan.updateMany({
        where: {
          ownerId,
          projectId,
          id: row.id,
          version: row.version,
          status: { not: "ARCHIVED" },
        },
        data: { position, version: { increment: 1 } },
      });
      if (changed.count !== 1) throw new ConflictException();
    }
  }

  private async nextPosition(
    tx: Prisma.TransactionClient,
    ownerId: string,
    projectId: string,
  ) {
    const where = { ownerId, projectId, status: { not: "ARCHIVED" as const } };
    const result = await tx.actionPlan.aggregate({
      where,
      _max: { position: true },
    });
    const position = result._max.position ?? -1;
    if (position < 2147483647) return position + 1;
    const rows = await tx.actionPlan.findMany({
      where,
      orderBy: [{ position: "asc" }, { id: "asc" }],
      select: { id: true, position: true, version: true },
    });
    await this.writeOrder(tx, ownerId, projectId, rows);
    return rows.length;
  }

  async list(ownerId: string, projectId: string, query: ActionPlanQuery) {
    await this.requireProject(this.prisma, ownerId, projectId);
    const { status, limit, after } = query;
    const rows = await this.prisma.actionPlan.findMany({
      where: {
        ownerId,
        projectId,
        ...(status === "all"
          ? {}
          : { status: status === "current" ? { not: "ARCHIVED" } : status }),
        ...(after
          ? {
              OR: [
                { position: { gt: after.position } },
                { position: after.position, id: { gt: after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      take: limit + 1,
      select: planSelect,
    });
    const items = rows.slice(0, limit);
    const last = items.at(-1);
    return {
      items: items.map(dto),
      nextCursor:
        rows.length > limit && last
          ? encodeActionPlanCursor({
              projectId,
              status,
              position: last.position,
              id: last.id,
            })
          : null,
    };
  }

  create(ownerId: string, projectId: string, input: ActionPlanFields) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockOwner(tx, ownerId);
      await this.requireProject(tx, ownerId, projectId, true);
      const position = await this.nextPosition(tx, ownerId, projectId);
      const row = await tx.actionPlan.create({
        data: {
          ...writeFields(input),
          ownerId,
          projectId,
          title: input.title,
          position,
        },
        select: planSelect,
      });
      return dto(row);
    });
  }

  async get(ownerId: string, id: string) {
    const row = await this.requirePlan(this.prisma, ownerId, id);
    return {
      ...dto(row),
      futureSessions: await this.futureSessions(this.prisma, ownerId, id),
    };
  }

  patch(ownerId: string, id: string, input: ActionPlanPatch) {
    const { version, expectedFutureSessions, ...fields } = input;
    return this.prisma.$transaction(async (tx) => {
      await this.lockOwner(tx, ownerId);
      const current = await this.requirePlan(tx, ownerId, id);
      await this.requireProject(tx, ownerId, current.projectId, true);
      if (current.version !== version) throw new ConflictException();
      if (fields.startDate !== undefined || fields.dueDate !== undefined)
        validatePeriod(
          fields.startDate === undefined
            ? current.startDate && current.startPrecision
              ? { date: current.startDate, precision: current.startPrecision }
              : null
            : fields.startDate,
          fields.dueDate === undefined
            ? current.dueDate && current.duePrecision
              ? { date: current.dueDate, precision: current.duePrecision }
              : null
            : fields.dueDate,
        );
      if (fields.status === "ARCHIVED" && current.status !== "ARCHIVED") {
        const impact = await this.futureSessions(tx, ownerId, id);
        if (
          (impact > 0 || expectedFutureSessions !== undefined) &&
          expectedFutureSessions !== impact
        )
          throw new ConflictException();
      }
      const position =
        current.status === "ARCHIVED" &&
        fields.status !== undefined &&
        fields.status !== "ARCHIVED"
          ? await this.nextPosition(tx, ownerId, current.projectId)
          : current.position;
      const changed = await tx.actionPlan.updateMany({
        where: { ownerId, id, version },
        data: { ...writeFields(fields), position, version: { increment: 1 } },
      });
      if (changed.count !== 1) throw new ConflictException();
      const series = { actionPlanId: id };
      if (fields.status === "ARCHIVED") await pauseSeries(tx, ownerId, series);
      else if (fields.status && current.status === "ARCHIVED")
        await resumeSeries(tx, ownerId, series);
      return dto(await this.requirePlan(tx, ownerId, id));
    });
  }

  remove(ownerId: string, id: string, version: number) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockOwner(tx, ownerId);
      const current = await this.requirePlan(tx, ownerId, id);
      await this.requireProject(tx, ownerId, current.projectId, true);
      if (current.version !== version) throw new ConflictException();
      const linked = await tx.task.count({ where: { actionPlanId: id } });
      if (linked > 0) throw new ConflictException("PLAN_HAS_TASKS");
      const deleted = await tx.actionPlan.deleteMany({
        where: { ownerId, id, version },
      });
      if (deleted.count !== 1) throw new ConflictException();
      return { deleted: true };
    });
  }

  move(ownerId: string, projectId: string, input: ActionPlanMove) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockOwner(tx, ownerId);
      await this.requireProject(tx, ownerId, projectId, true);
      const rows = await tx.actionPlan.findMany({
        where: { ownerId, projectId, status: { not: "ARCHIVED" } },
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { id: true, position: true, version: true },
      });
      const source = rows.find((row) => row.id === input.id);
      const target = rows.find((row) => row.id === input.targetId);
      if (!source || !target) throw new NotFoundException();
      if (
        source.version !== input.version ||
        target.version !== input.targetVersion
      )
        throw new ConflictException();
      const ordered = rows.filter((row) => row.id !== source.id);
      const index = ordered.findIndex((row) => row.id === target.id);
      ordered.splice(index + (input.placement === "after" ? 1 : 0), 0, source);
      await this.writeOrder(tx, ownerId, projectId, ordered);
      return { reordered: true };
    });
  }
}
