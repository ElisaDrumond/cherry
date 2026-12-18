import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import { encodeAreaCursor } from "./area-contract";
import type { AreaFields, AreaPatch, AreaQuery } from "./area-contract";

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

  create(ownerId: string, input: AreaFields) {
    return this.prisma.area.create({
      data: { ...input, ownerId },
      select: areaSelect,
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

  patch(ownerId: string, id: string, input: AreaPatch) {
    const { version, archived, ...fields } = input;
    return this.prisma.$transaction(async (tx) => {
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
