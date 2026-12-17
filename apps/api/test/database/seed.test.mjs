import assert from "node:assert/strict";
import process from "node:process";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../dist/generated/prisma/client.js";
import {
  fixtureIds,
  seedDevelopmentFixtures,
} from "../../dist/database/development-fixtures.js";

if (process.env.CHERRY_DATABASE_TESTS !== "isolated") {
  throw new Error("Use the isolated test:database runner.");
}

test("development fixtures are deterministic, relational and non-destructive", async (t) => {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  t.after(() => prisma.$disconnect());
  const ids = fixtureIds;
  const owners = { ownerId: { in: [ids.ownerA, ids.ownerB] } };

  await t.test(
    "two CLI seed executions produce exactly the expected rows",
    async () => {
      const counts = await Promise.all([
        prisma.user.count({ where: { id: { in: [ids.ownerA, ids.ownerB] } } }),
        prisma.area.count({ where: owners }),
        prisma.project.count({ where: owners }),
        prisma.actionPlan.count({ where: owners }),
        prisma.task.count({ where: owners }),
        prisma.checklistItem.count({ where: owners }),
        prisma.recurrenceRule.count({ where: owners }),
        prisma.taskOccurrence.count({ where: owners }),
        prisma.checklistItemState.count({ where: owners }),
        prisma.session.count({ where: owners }),
        prisma.availabilityRule.count({ where: owners }),
      ]);
      assert.deepEqual(counts, [2, 2, 2, 2, 4, 1, 1, 5, 2, 4, 1]);
      assert.equal(
        await prisma.authIdentity.count({
          where: { userId: { in: [ids.ownerA, ids.ownerB] } },
        }),
        0,
      );
      assert.equal(await prisma.googleConnection.count({ where: owners }), 0);
    },
  );

  await t.test(
    "planning, Inbox, recurrence and occurrence completion remain distinct",
    async () => {
      const project = await prisma.project.findUniqueOrThrow({
        where: { id: ids.projectA },
        include: { area: true, plans: { include: { tasks: true } } },
      });
      assert.equal(project.area.id, ids.areaA);
      assert.equal(project.plans[0].id, ids.planA);
      assert.equal(project.plans[0].tasks.length, 2);
      const inbox = await prisma.task.findUniqueOrThrow({
        where: { id: ids.inboxTask },
        include: { occurrences: { include: { sessions: true } } },
      });
      assert.equal(inbox.actionPlanId, null);
      assert.equal(inbox.occurrences[0].sessions.length, 0);
      const recurring = await prisma.task.findUniqueOrThrow({
        where: { id: ids.recurringTask },
        include: {
          recurrence: true,
          occurrences: {
            include: { checklist: true },
            orderBy: { recurrenceKey: "asc" },
          },
        },
      });
      assert.equal(recurring.recurrence.frequency, "WEEKLY");
      assert.deepEqual(
        recurring.occurrences.map((row) => row.status),
        ["DONE", "IN_PROGRESS"],
      );
      assert.deepEqual(
        recurring.occurrences.map((row) => row.checklist[0].isDone),
        [true, false],
      );
      assert.equal(recurring.occurrences[1].completedAt, null);
    },
  );

  await t.test(
    "native DATE, TIME and TIMESTAMPTZ survive Prisma round trips",
    async () => {
      const task = await prisma.task.findUniqueOrThrow({
        where: { id: ids.singleTask },
      });
      assert.equal(task.dueDate.toISOString(), "2027-01-11T00:00:00.000Z");
      const availability = await prisma.availabilityRule.findFirstOrThrow({
        where: { ownerId: ids.ownerA },
      });
      assert.equal(
        availability.startLocal.toISOString(),
        "1970-01-01T09:00:00.000Z",
      );
      const sessions = await prisma.session.findMany({
        where: { ...owners, startAt: new Date("2027-01-11T12:00:00Z") },
      });
      assert.equal(sessions.length, 2);
      assert.equal(new Set(sessions.map((row) => row.ownerId)).size, 2);
      assert.equal(sessions[0].timezone, "America/Sao_Paulo");
    },
  );

  await t.test(
    "reexecution preserves local edits and unrelated data",
    async () => {
      const unrelatedId = randomUUID();
      await prisma.user.create({
        data: {
          id: unrelatedId,
          email: "unrelated@example.invalid",
          timezone: "UTC",
          locale: "pt-BR",
        },
      });
      const updated = await prisma.task.update({
        where: { id: ids.singleTask },
        data: { title: "Local fixture edit" },
      });
      await seedDevelopmentFixtures(prisma);
      const preserved = await prisma.task.findUniqueOrThrow({
        where: { id: ids.singleTask },
      });
      assert.equal(preserved.title, "Local fixture edit");
      assert.equal(
        preserved.updatedAt.toISOString(),
        updated.updatedAt.toISOString(),
      );
      assert.equal(await prisma.user.count({ where: { id: unrelatedId } }), 1);
      assert.equal(await prisma.task.count({ where: owners }), 4);
    },
  );

  await t.test(
    "Prisma transactions commit related rows and roll back on failure",
    async () => {
      const taskId = randomUUID();
      await prisma.$transaction(async (tx) => {
        await tx.task.create({
          data: { id: taskId, ownerId: ids.ownerA, title: "Atomic fixture" },
        });
        await tx.outboxEvent.create({
          data: {
            ownerId: ids.ownerA,
            aggregateId: taskId,
            type: "fixture.created",
          },
        });
      });
      assert.equal(
        await prisma.outboxEvent.count({ where: { aggregateId: taskId } }),
        1,
      );
      const rejectedId = randomUUID();
      await assert.rejects(
        prisma.$transaction(async (tx) => {
          await tx.task.create({
            data: {
              id: rejectedId,
              ownerId: ids.ownerA,
              title: "Rollback fixture",
            },
          });
          await tx.outboxEvent.create({
            data: {
              ownerId: randomUUID(),
              aggregateId: rejectedId,
              type: "fixture.created",
            },
          });
        }),
      );
      assert.equal(await prisma.task.count({ where: { id: rejectedId } }), 0);
      assert.equal(
        await prisma.outboxEvent.count({ where: { aggregateId: rejectedId } }),
        0,
      );
    },
  );
});
