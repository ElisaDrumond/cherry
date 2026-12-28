import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "../../generated/prisma/client";
import { pauseSeries, resumeSeries } from "../recurrence/series";
import { PrismaService } from "../../database/prisma.service";
import {
  encodeProjectCursor,
  formatCivilBoundary,
  validatePeriod,
  validateNewStartDate,
} from "./project-contract";
import type {
  CivilBoundary,
  ProjectFields,
  ProjectPatch,
  ProjectQuery,
} from "./project-contract";

const projectSelect = {
  id: true,
  title: true,
  areaId: true,
  area: { select: { id: true, name: true, color: true, archivedAt: true } },
  objective: true,
  description: true,
  color: true,
  priority: true,
  startDate: true,
  startPrecision: true,
  dueDate: true,
  duePrecision: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  version: true,
} as const;

type ProjectRow = Prisma.ProjectGetPayload<{ select: typeof projectSelect }>;

function dto(row: ProjectRow) {
  const { startDate, startPrecision, dueDate, duePrecision, ...fields } = row;
  return {
    ...fields,
    startDate: formatCivilBoundary(startDate, startPrecision),
    dueDate: formatCivilBoundary(dueDate, duePrecision),
    effectiveColor: row.color ?? row.area?.color ?? null,
  };
}

function boundary(
  date: Date | null,
  precision: CivilBoundary["precision"] | null,
): CivilBoundary | null {
  return date && precision ? { date, precision } : null;
}

function writeFields(input: Partial<ProjectFields>) {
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
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  // Match the area mutation lock: archive/delete and new assignment serialize.
  private async lockOwner(tx: Prisma.TransactionClient, ownerId: string) {
    const [owner] = await tx.$queryRaw<
      { timezone: string }[]
    >`SELECT timezone FROM "User" WHERE id = ${ownerId}::uuid FOR NO KEY UPDATE`;
    if (!owner) throw new NotFoundException();
    return owner.timezone;
  }

  private async requireArea(
    tx: Prisma.TransactionClient,
    ownerId: string,
    id: string,
    assigning: boolean,
  ) {
    const area = await tx.area.findFirst({
      where: { id, ownerId },
      select: { archivedAt: true },
    });
    if (!area) throw new NotFoundException();
    if (assigning && area.archivedAt) throw new ConflictException();
  }

  private futureSessions(
    tx: Prisma.TransactionClient,
    ownerId: string,
    projectId: string,
  ) {
    return tx.session.count({
      where: {
        ownerId,
        status: "SCHEDULED",
        endAt: { gt: new Date() },
        occurrence: { task: { actionPlan: { projectId } } },
      },
    });
  }

  async list(ownerId: string, query: ProjectQuery) {
    const { area, status, limit, after } = query;
    if (area !== "all" && area !== "none")
      await this.requireArea(this.prisma, ownerId, area, false);
    const rows = await this.prisma.project.findMany({
      where: {
        ownerId,
        ...(area === "all" ? {} : { areaId: area === "none" ? null : area }),
        ...(status === "all"
          ? {}
          : { status: status === "current" ? { not: "ARCHIVED" } : status }),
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
      select: projectSelect,
    });
    const items = rows.slice(0, limit);
    const last = items.at(-1);
    return {
      items: items.map(dto),
      nextCursor:
        rows.length > limit && last
          ? encodeProjectCursor({
              status,
              area,
              id: last.id,
              createdAt: last.createdAt.toISOString(),
            })
          : null,
    };
  }

  create(ownerId: string, input: ProjectFields) {
    return this.prisma.$transaction(async (tx) => {
      const timezone = await this.lockOwner(tx, ownerId);
      validateNewStartDate(input.startDate, null, timezone);
      if (input.areaId) await this.requireArea(tx, ownerId, input.areaId, true);
      const row = await tx.project.create({
        data: { ...writeFields(input), ownerId, title: input.title },
        select: projectSelect,
      });
      return dto(row);
    });
  }

  async get(ownerId: string, id: string) {
    const row = await this.prisma.project.findFirst({
      where: { ownerId, id },
      select: projectSelect,
    });
    if (!row) throw new NotFoundException();
    return {
      ...dto(row),
      futureSessions: await this.futureSessions(this.prisma, ownerId, id),
      linkedPlans: await this.prisma.actionPlan.count({
        where: { ownerId, projectId: id },
      }),
    };
  }

  remove(
    ownerId: string,
    id: string,
    input: { version: number; confirmation: string },
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockOwner(tx, ownerId);
      const current = await tx.project.findFirst({
        where: { ownerId, id },
        select: { title: true, version: true },
      });
      if (!current) throw new NotFoundException();
      const linkedPlans = await tx.actionPlan.count({
        where: { ownerId, projectId: id },
      });
      if (
        current.version !== input.version ||
        (input.confirmation !== current.title &&
          (linkedPlans > 0 || input.confirmation !== ""))
      )
        throw new ConflictException();
      const task = { actionPlan: { projectId: id } };
      const occurrence = { task };
      const session = { occurrence };
      await tx.eventMapping.deleteMany({ where: { ownerId, session } });
      await tx.session.deleteMany({ where: { ownerId, occurrence } });
      await tx.checklistItemState.deleteMany({
        where: { ownerId, occurrence },
      });
      await tx.checklistItem.deleteMany({ where: { ownerId, task } });
      await tx.recurrenceRule.deleteMany({ where: { ownerId, task } });
      await tx.occurrenceTransition.deleteMany({
        where: { ownerId, occurrence },
      });
      await tx.taskOccurrence.deleteMany({ where: { ownerId, task } });
      await tx.task.deleteMany({ where: { ownerId, ...task } });
      await tx.actionPlan.deleteMany({ where: { ownerId, projectId: id } });
      const removed = await tx.project.deleteMany({
        where: { ownerId, id, version: input.version },
      });
      if (removed.count !== 1) throw new ConflictException();
      return { id };
    });
  }

  patch(ownerId: string, id: string, input: ProjectPatch) {
    const { version, expectedFutureSessions, ...fields } = input;
    return this.prisma.$transaction(async (tx) => {
      const timezone = await this.lockOwner(tx, ownerId);
      const current = await tx.project.findFirst({
        where: { ownerId, id },
        select: projectSelect,
      });
      if (!current) throw new NotFoundException();
      if (current.version !== version) throw new ConflictException();
      if (fields.areaId && fields.areaId !== current.areaId)
        await this.requireArea(tx, ownerId, fields.areaId, true);
      validateNewStartDate(
        fields.startDate,
        boundary(current.startDate, current.startPrecision),
        timezone,
      );
      if (fields.startDate !== undefined || fields.dueDate !== undefined)
        validatePeriod(
          fields.startDate === undefined
            ? boundary(current.startDate, current.startPrecision)
            : fields.startDate,
          fields.dueDate === undefined
            ? boundary(current.dueDate, current.duePrecision)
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
      const changed = await tx.project.updateMany({
        where: { ownerId, id, version },
        data: { ...writeFields(fields), version: { increment: 1 } },
      });
      if (changed.count !== 1) throw new ConflictException();
      const series = { actionPlan: { projectId: id } };
      if (fields.status === "ARCHIVED") await pauseSeries(tx, ownerId, series);
      else if (fields.status && current.status === "ARCHIVED")
        await resumeSeries(tx, ownerId, series);
      const row = await tx.project.findFirst({
        where: { ownerId, id },
        select: projectSelect,
      });
      if (!row) throw new NotFoundException();
      return dto(row);
    });
  }
}
