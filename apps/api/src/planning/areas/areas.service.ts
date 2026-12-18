import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { encodeAreaCursor } from "./area-contract";
import type {
  AreaFields,
  AreaMove,
  AreaPatch,
  AreaQuery,
} from "./area-contract";

const areaSelect = {
  id: true,
  name: true,
  color: true,
  position: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  version: true,
} as const;

@Injectable()
export class AreasService {
  constructor(private readonly prisma: PrismaService) {}

  async list(ownerId: string, query: AreaQuery) {
    const { state, limit, after } = query;
    const rows = await this.prisma.area.findMany({
      where: {
        ownerId,
        ...(state === "active" ? { archivedAt: null } : {}),
        ...(state === "archived" ? { archivedAt: { not: null } } : {}),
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
      select: areaSelect,
    });
    const items = rows.slice(0, limit);
    const last = items.at(-1);
    return {
      items,
      nextCursor:
        rows.length > limit && last
          ? encodeAreaCursor({ state, position: last.position, id: last.id })
          : null,
    };
  }

  // Serialize area writes for a single owner, including create and restore.
  private async lockOwner(tx: Prisma.TransactionClient, ownerId: string) {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${ownerId}::uuid FOR NO KEY UPDATE`;
  }

  private async nextPosition(tx: Prisma.TransactionClient, ownerId: string) {
    const result = await tx.area.aggregate({
      where: { ownerId, archivedAt: null },
      _max: { position: true },
    });
    const position = result._max.position ?? -1;
    if (position < 2147483647) return position + 1;

    // Normalize legacy manually assigned positions before appending.
    const rows = await tx.area.findMany({
      where: { ownerId, archivedAt: null },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      select: { id: true, version: true, position: true },
    });
    await this.writeOrder(tx, ownerId, rows);
    return rows.length;
  }

  private async writeOrder(
    tx: Prisma.TransactionClient,
    ownerId: string,
    rows: { id: string; version: number; position: number }[],
  ) {
    for (const [position, row] of rows.entries()) {
      if (row.position === position) continue;
      const changed = await tx.area.updateMany({
        where: { ownerId, id: row.id, version: row.version, archivedAt: null },
        data: { position, version: { increment: 1 } },
      });
      if (changed.count !== 1) throw new ConflictException();
    }
  }

  create(ownerId: string, input: AreaFields) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockOwner(tx, ownerId);
      const position = await this.nextPosition(tx, ownerId);
      return tx.area.create({
        data: { ...input, ownerId, position },
        select: areaSelect,
      });
    });
  }

  move(ownerId: string, input: AreaMove) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockOwner(tx, ownerId);
      const rows = await tx.area.findMany({
        where: { ownerId, archivedAt: null },
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { id: true, version: true, position: true },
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
      await this.writeOrder(tx, ownerId, ordered);
      return { reordered: true };
    });
  }

  async get(ownerId: string, id: string) {
    const area = await this.prisma.area.findFirst({
      where: { ownerId, id },
      select: areaSelect,
    });
    if (!area) throw new NotFoundException();
    return area;
  }

  async remove(ownerId: string, id: string, version: number) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.lockOwner(tx, ownerId);
        const current = await tx.area.findFirst({
          where: { ownerId, id },
          select: { version: true },
        });
        if (!current) throw new NotFoundException();
        if (current.version !== version) throw new ConflictException();

        const deleted = await tx.area.deleteMany({
          where: { ownerId, id, version, projects: { none: {} } },
        });
        if (deleted.count !== 1) throw new ConflictException();
        return { deleted: true };
      });
    } catch (error) {
      // The restrictive FK also protects against a concurrent project assignment.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2003"
      )
        throw new ConflictException();
      throw error;
    }
  }

  patch(ownerId: string, id: string, input: AreaPatch) {
    const { version, archived, ...fields } = input;
    return this.prisma.$transaction(async (tx) => {
      await this.lockOwner(tx, ownerId);
      const current = await tx.area.findFirst({
        where: { ownerId, id },
        select: areaSelect,
      });
      if (!current) throw new NotFoundException();
      if (current.version !== version) throw new ConflictException();

      const changed = await tx.area.updateMany({
        where: { ownerId, id, version },
        data: {
          ...fields,
          ...(archived === false && current.archivedAt
            ? { position: await this.nextPosition(tx, ownerId) }
            : {}),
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
      const updated = await tx.area.findFirst({
        where: { ownerId, id },
        select: areaSelect,
      });
      if (!updated) throw new NotFoundException();
      return updated;
    });
  }
}
