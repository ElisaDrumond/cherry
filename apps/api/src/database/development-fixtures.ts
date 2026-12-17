import type { PrismaClient } from "../generated/prisma/client";

const fixtureId = (sequence: number): string =>
  `f0040000-0000-4000-8000-${String(sequence).padStart(12, "0")}`;

export const fixtureIds = {
  ownerA: fixtureId(1),
  ownerB: fixtureId(2),
  areaA: fixtureId(3),
  areaB: fixtureId(4),
  projectA: fixtureId(5),
  projectB: fixtureId(6),
  planA: fixtureId(7),
  planB: fixtureId(8),
  singleTask: fixtureId(9),
  recurringTask: fixtureId(10),
  inboxTask: fixtureId(11),
  otherTask: fixtureId(12),
  checklistItem: fixtureId(13),
  recurrence: fixtureId(14),
  singleOccurrence: fixtureId(15),
  doneOccurrence: fixtureId(16),
  openOccurrence: fixtureId(17),
  inboxOccurrence: fixtureId(18),
  otherOccurrence: fixtureId(19),
};

const metadata = {
  createdAt: new Date("2027-01-01T00:00:00.000Z"),
  updatedAt: new Date("2027-01-01T00:00:00.000Z"),
};

export async function seedDevelopmentFixtures(
  prisma: PrismaClient,
): Promise<void> {
  const ids = fixtureIds;
  await prisma.$transaction(
    async (tx) => {
      for (const [id, email] of [
        [ids.ownerA, "planner.one@example.invalid"],
        [ids.ownerB, "planner.two@example.invalid"],
      ]) {
        await tx.user.upsert({
          where: { id },
          update: {},
          create: {
            id,
            email,
            timezone: "America/Sao_Paulo",
            locale: "pt-BR",
            ...metadata,
          },
        });
      }
      for (const [id, ownerId, name] of [
        [ids.areaA, ids.ownerA, "Fixture learning"],
        [ids.areaB, ids.ownerB, "Fixture personal"],
      ]) {
        await tx.area.upsert({
          where: { id },
          update: {},
          create: { id, ownerId, name, ...metadata },
        });
      }
      await tx.project.upsert({
        where: { id: ids.projectA },
        update: {},
        create: {
          id: ids.projectA,
          ownerId: ids.ownerA,
          areaId: ids.areaA,
          title: "Fixture language practice",
          objective: "Practice a little each week",
          ...metadata,
        },
      });
      await tx.project.upsert({
        where: { id: ids.projectB },
        update: {},
        create: {
          id: ids.projectB,
          ownerId: ids.ownerB,
          areaId: ids.areaB,
          title: "Fixture reading project",
          status: "COMPLETED",
          ...metadata,
        },
      });
      await tx.actionPlan.upsert({
        where: { id: ids.planA },
        update: {},
        create: {
          id: ids.planA,
          ownerId: ids.ownerA,
          projectId: ids.projectA,
          title: "Fixture weekly practice",
          ...metadata,
        },
      });
      await tx.actionPlan.upsert({
        where: { id: ids.planB },
        update: {},
        create: {
          id: ids.planB,
          ownerId: ids.ownerB,
          projectId: ids.projectB,
          title: "Fixture completed plan",
          status: "COMPLETED",
          ...metadata,
        },
      });

      for (const data of [
        {
          id: ids.singleTask,
          ownerId: ids.ownerA,
          actionPlanId: ids.planA,
          title: "Fixture choose a book",
          estimateMinutes: 30,
          dueDate: new Date("2027-01-11T00:00:00Z"),
        },
        {
          id: ids.recurringTask,
          ownerId: ids.ownerA,
          actionPlanId: ids.planA,
          title: "Fixture conversation practice",
          estimateMinutes: 60,
        },
        { id: ids.inboxTask, ownerId: ids.ownerA, title: "Fixture inbox note" },
        {
          id: ids.otherTask,
          ownerId: ids.ownerB,
          actionPlanId: ids.planB,
          title: "Fixture finish reading",
          estimateMinutes: 60,
        },
      ]) {
        await tx.task.upsert({
          where: { id: data.id },
          update: {},
          create: { ...data, ...metadata },
        });
      }
      await tx.checklistItem.upsert({
        where: { id: ids.checklistItem },
        update: {},
        create: {
          id: ids.checklistItem,
          ownerId: ids.ownerA,
          taskId: ids.recurringTask,
          label: "Fixture prepare vocabulary",
          ...metadata,
        },
      });
      await tx.recurrenceRule.upsert({
        where: { id: ids.recurrence },
        update: {},
        create: {
          id: ids.recurrence,
          ownerId: ids.ownerA,
          taskId: ids.recurringTask,
          frequency: "WEEKLY",
          weekdays: [1, 3],
          startDate: new Date("2027-01-11T00:00:00Z"),
          endDate: new Date("2027-02-28T00:00:00Z"),
          timezone: "America/Sao_Paulo",
          ...metadata,
        },
      });

      await tx.taskOccurrence.upsert({
        where: { id: ids.singleOccurrence },
        update: {},
        create: {
          id: ids.singleOccurrence,
          ownerId: ids.ownerA,
          taskId: ids.singleTask,
          recurrenceKey: "single",
          plannedDate: new Date("2027-01-11T00:00:00Z"),
          ...metadata,
        },
      });
      await tx.taskOccurrence.upsert({
        where: { id: ids.doneOccurrence },
        update: {},
        create: {
          id: ids.doneOccurrence,
          ownerId: ids.ownerA,
          taskId: ids.recurringTask,
          recurrenceKey: "2027-01-11",
          plannedDate: new Date("2027-01-11T00:00:00Z"),
          status: "DONE",
          completedAt: new Date("2027-01-11T15:00:00Z"),
          ...metadata,
        },
      });
      await tx.taskOccurrence.upsert({
        where: { id: ids.openOccurrence },
        update: {},
        create: {
          id: ids.openOccurrence,
          ownerId: ids.ownerA,
          taskId: ids.recurringTask,
          recurrenceKey: "2027-01-13",
          plannedDate: new Date("2027-01-13T00:00:00Z"),
          status: "IN_PROGRESS",
          ...metadata,
        },
      });
      await tx.taskOccurrence.upsert({
        where: { id: ids.inboxOccurrence },
        update: {},
        create: {
          id: ids.inboxOccurrence,
          ownerId: ids.ownerA,
          taskId: ids.inboxTask,
          recurrenceKey: "single",
          ...metadata,
        },
      });
      await tx.taskOccurrence.upsert({
        where: { id: ids.otherOccurrence },
        update: {},
        create: {
          id: ids.otherOccurrence,
          ownerId: ids.ownerB,
          taskId: ids.otherTask,
          recurrenceKey: "single",
          status: "DONE",
          completedAt: new Date("2027-01-11T13:00:00Z"),
          ...metadata,
        },
      });

      for (const [sequence, occurrenceId, isDone] of [
        [20, ids.doneOccurrence, true],
        [21, ids.openOccurrence, false],
      ] as const) {
        const id = fixtureId(sequence);
        await tx.checklistItemState.upsert({
          where: { id },
          update: {},
          create: {
            id,
            ownerId: ids.ownerA,
            taskId: ids.recurringTask,
            occurrenceId,
            checklistItemId: ids.checklistItem,
            isDone,
            ...metadata,
          },
        });
      }
      for (const [sequence, ownerId, occurrenceId, startAt, endAt] of [
        [
          22,
          ids.ownerA,
          ids.singleOccurrence,
          "2027-01-11T12:00:00Z",
          "2027-01-11T13:00:00Z",
        ],
        [
          23,
          ids.ownerA,
          ids.doneOccurrence,
          "2027-01-11T14:00:00Z",
          "2027-01-11T15:00:00Z",
        ],
        [
          24,
          ids.ownerA,
          ids.openOccurrence,
          "2027-01-13T14:00:00Z",
          "2027-01-13T14:30:00Z",
        ],
        [
          25,
          ids.ownerB,
          ids.otherOccurrence,
          "2027-01-11T12:00:00Z",
          "2027-01-11T13:00:00Z",
        ],
      ] as const) {
        const id = fixtureId(sequence);
        await tx.session.upsert({
          where: { id },
          update: {},
          create: {
            id,
            ownerId,
            occurrenceId,
            startAt: new Date(startAt),
            endAt: new Date(endAt),
            timezone: "America/Sao_Paulo",
            ...metadata,
          },
        });
      }
      await tx.availabilityRule.upsert({
        where: { id: fixtureId(26) },
        update: {},
        create: {
          id: fixtureId(26),
          ownerId: ids.ownerA,
          weekday: 1,
          startLocal: new Date("1970-01-01T09:00:00Z"),
          endLocal: new Date("1970-01-01T17:00:00Z"),
          timezone: "America/Sao_Paulo",
          ...metadata,
        },
      });
    },
    { timeout: 15000 },
  );
}
