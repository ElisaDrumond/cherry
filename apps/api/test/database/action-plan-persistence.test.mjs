import assert from "node:assert/strict";
import process from "node:process";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../dist/generated/prisma/client.js";

if (process.env.CHERRY_DATABASE_TESTS !== "isolated")
  throw new Error("Use test:database.");

test("action plan persistence preserves civil precision, ownership and restrictive history", async (t) => {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  t.after(() => prisma.$disconnect());
  const owner = await prisma.user.create({
    data: {
      email: "plan-persistence@example.invalid",
      timezone: "UTC",
      locale: "pt-BR",
    },
  });
  const foreign = await prisma.user.create({
    data: {
      email: "plan-persistence-foreign@example.invalid",
      timezone: "UTC",
      locale: "pt-BR",
    },
  });
  const project = await prisma.project.create({
    data: { ownerId: owner.id, title: "Plan persistence" },
  });
  const plan = await prisma.actionPlan.create({
    data: {
      ownerId: owner.id,
      projectId: project.id,
      title: "Civil plan",
      startDate: new Date("2027-02-01T00:00:00Z"),
      startPrecision: "MONTH",
      dueDate: new Date("2027-02-28T00:00:00Z"),
      duePrecision: "DAY",
    },
  });
  assert.equal(plan.startDate.toISOString(), "2027-02-01T00:00:00.000Z");
  assert.equal(plan.startPrecision, "MONTH");
  assert.equal(plan.duePrecision, "DAY");
  await assert.rejects(
    prisma.actionPlan.create({
      data: {
        ownerId: foreign.id,
        projectId: project.id,
        title: "Foreign parent",
      },
    }),
    { code: "P2003" },
  );
  await assert.rejects(
    prisma.actionPlan.create({
      data: {
        ownerId: owner.id,
        projectId: randomUUID(),
        title: "Missing parent",
      },
    }),
    { code: "P2003" },
  );
  for (const data of [
    { startDate: new Date("2027-02-01T00:00:00Z") },
    { duePrecision: "DAY" },
    { startDate: new Date("2027-02-02T00:00:00Z"), startPrecision: "MONTH" },
    { dueDate: new Date("2027-02-02T00:00:00Z"), duePrecision: "MONTH" },
  ]) {
    await assert.rejects(
      prisma.actionPlan.create({
        data: {
          ownerId: owner.id,
          projectId: project.id,
          title: "Invalid precision",
          ...data,
        },
      }),
    );
  }
  const task = await prisma.task.create({
    data: {
      ownerId: owner.id,
      actionPlanId: plan.id,
      title: "Existing history",
    },
  });
  await assert.rejects(prisma.actionPlan.delete({ where: { id: plan.id } }), {
    code: "P2003",
  });
  assert.equal(
    (await prisma.task.findUniqueOrThrow({ where: { id: task.id } }))
      .actionPlanId,
    plan.id,
  );
});
