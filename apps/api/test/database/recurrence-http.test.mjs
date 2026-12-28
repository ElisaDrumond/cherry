import "reflect-metadata";
import assert from "node:assert/strict";
import process from "node:process";
import { randomBytes } from "node:crypto";
import { URL, URLSearchParams } from "node:url";
import { test } from "node:test";
import { Test } from "@nestjs/testing";
import { AppModule } from "../../dist/app.module.js";
import {
  AUTH_CONFIG,
  AUTH_EMAIL_SENDER,
  AuthService,
} from "../../dist/auth/auth.service.js";
import { readAuthConfig } from "../../dist/auth/auth.config.js";
import { generateOccurrences } from "../../dist/planning/recurrence/series.js";

if (process.env.CHERRY_DATABASE_TESTS !== "isolated")
  throw new Error("Use test:database.");

const DAY = 86400000;
// Every rule here uses UTC, so the civil day is the one of the instant.
const today = () => new Date(new Date().toISOString().slice(0, 10));
const plus = (days) => new Date(today().getTime() + days * DAY);
const text = (date) => date.toISOString().slice(0, 10);

test("recurring tasks generate, pause and expose independent dates", async (t) => {
  const config = readAuthConfig({
    AUTH_SECRET: randomBytes(32).toString("hex"),
    AUTH_ORIGIN: "http://127.0.0.1:5173",
  });
  const tokens = new Map();
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(AUTH_CONFIG)
    .useValue(config)
    .overrideProvider(AUTH_EMAIL_SENDER)
    .useValue(async (email, url) => {
      tokens.set(
        email,
        new URLSearchParams(new URL(url).hash.slice(1)).get("token"),
      );
    })
    .compile();
  const app = module.createNestApplication({ logger: false });
  app.setGlobalPrefix("api/v1");
  await app.listen(0, "127.0.0.1");
  t.after(() => app.close());
  const prisma = app.get(AuthService).prisma;
  const base = `${await app.getUrl()}/api/v1`;
  const call = (path, method = "GET", cookie = "", body) =>
    globalThis.fetch(`${base}${path}`, {
      method,
      headers: {
        origin: config.origin,
        cookie,
        "content-type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  async function login(email) {
    await call("/auth/email/request", "POST", "", { email });
    const response = await call("/auth/email/confirm", "POST", "", {
      token: tokens.get(email),
    });
    assert.equal(response.status, 200);
    const cookie = response.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    return { cookie, ...(await (await call("/me", "GET", cookie)).json()) };
  }
  const alice = await login("recurrence-alice@example.invalid");
  const bob = await login("recurrence-bob@example.invalid");
  async function ok(path, method, body, cookie = alice.cookie) {
    const response = await call(path, method, cookie, body);
    assert.ok(
      response.ok,
      `${method} ${path}: ${await response.clone().text()}`,
    );
    return response.json();
  }
  const daily = (fields = {}) => ({
    frequency: "DAILY",
    startDate: text(today()),
    timezone: "UTC",
    ...fields,
  });
  const project = await ok("/projects", "POST", { title: "Series" });
  const newPlan = (title, projectId = project.id) =>
    ok(`/projects/${projectId}/plans`, "POST", { title });
  const newTask = (fields) =>
    ok("/tasks", "POST", { title: "Daily", recurrence: daily(), ...fields });
  const list = (planId, query = "") =>
    ok(`/occurrences?actionPlanId=${planId}${query}`, "GET");
  const stored = (taskId) =>
    prisma.taskOccurrence.findMany({
      where: { taskId },
      orderBy: { plannedDate: "asc" },
    });
  const ruleOf = (taskId) =>
    prisma.recurrenceRule.findFirstOrThrow({ where: { taskId } });
  // Moves a series back in time, as if nobody had opened it since.
  const rewind = (taskId, data) =>
    prisma.recurrenceRule.updateMany({ where: { taskId }, data });

  await t.test("creation stores the rule and its dates together", async () => {
    const plan = await newPlan("Create");
    const task = await newTask({
      actionPlanId: plan.id,
      checklist: [{ label: "A" }],
      // Ends well inside the horizon, whichever day it is in São Paulo.
      recurrence: daily({
        interval: 20,
        endDate: text(plus(60)),
        timezone: "America/Sao_Paulo",
      }),
    });
    assert.equal(task.occurrence, null);
    assert.equal(task.dueDate, null);
    assert.deepEqual(task.recurrence, {
      frequency: "DAILY",
      interval: 20,
      weekdays: [],
      monthDay: null,
      startDate: text(today()),
      endDate: text(plus(60)),
      timezone: "America/Sao_Paulo",
    });
    const rows = await stored(task.id);
    assert.equal(rows.length, 4);
    for (const row of rows) {
      assert.equal(row.recurrenceKey, text(row.plannedDate));
      assert.deepEqual(row.dueDate, row.plannedDate);
      assert.equal(row.status, "TODO");
    }
    // The account time zone never replaces the one saved in the rule.
    await prisma.user.update({
      where: { id: alice.id },
      data: { timezone: "Asia/Tokyo" },
    });
    await list(plan.id);
    assert.equal((await ruleOf(task.id)).timezone, "America/Sao_Paulo");
  });

  await t.test("a failed generation leaves nothing behind", async () => {
    await prisma.$executeRaw`CREATE FUNCTION cherry_series_probe() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Controlled series failure'; END $$`;
    try {
      await prisma.$executeRaw`CREATE TRIGGER "TaskOccurrence_probe" BEFORE INSERT ON "TaskOccurrence" FOR EACH ROW EXECUTE FUNCTION cherry_series_probe()`;
      const response = await call("/tasks", "POST", alice.cookie, {
        title: "Rollback series",
        recurrence: daily(),
      });
      assert.equal(response.status, 500);
    } finally {
      await prisma.$executeRaw`DROP TRIGGER IF EXISTS "TaskOccurrence_probe" ON "TaskOccurrence"`;
      await prisma.$executeRaw`DROP FUNCTION cherry_series_probe()`;
    }
    const where = { title: "Rollback series" };
    assert.equal(await prisma.task.count({ where }), 0);
    assert.equal(
      await prisma.recurrenceRule.count({ where: { task: where } }),
      0,
    );
  });

  await t.test("invalid rules are refused with a stable code", async () => {
    const create = (recurrence, fields = {}) =>
      call("/tasks", "POST", alice.cookie, {
        title: "X",
        recurrence,
        ...fields,
      });
    const never = await create({
      frequency: "MONTHLY",
      monthDay: 31,
      interval: 12,
      startDate: "2028-02-01",
      timezone: "UTC",
    });
    assert.equal(never.status, 400);
    assert.equal((await never.json()).message, "RECURRENCE_WITHOUT_DATES");
    assert.equal(
      (await create(daily({ startDate: text(plus(-2)) }))).status,
      400,
    );
    assert.equal(
      (await create(daily(), { dueDate: text(today()) })).status,
      400,
    );
    const task = await newTask({});
    for (const body of [
      { version: 1, dueDate: text(today()) },
      { version: 1, recurrence: daily() },
    ])
      assert.equal(
        (await call(`/tasks/${task.id}`, "PATCH", alice.cookie, body)).status,
        400,
      );
    await ok(`/tasks/${task.id}`, "PATCH", {
      version: 1,
      title: "Renamed",
      dueDate: null,
    });
  });

  await t.test(
    "T-04: reprocessing and concurrent readings never duplicate dates",
    async () => {
      const plan = await newPlan("Repeat");
      const task = await newTask({
        actionPlanId: plan.id,
        recurrence: {
          frequency: "WEEKLY",
          weekdays: [1, 4],
          startDate: text(today()),
          timezone: "UTC",
        },
      });
      const before = await stored(task.id);
      // Same dates again, and half of them missing, with rivals.
      await prisma.taskOccurrence.deleteMany({
        where: { taskId: task.id, plannedDate: { gt: plus(40) } },
      });
      await rewind(task.id, { generatedThrough: null });
      await Promise.all(Array.from({ length: 8 }, () => list(plan.id)));
      const after = await stored(task.id);
      assert.deepEqual(
        after.map(({ recurrenceKey }) => recurrenceKey),
        before.map(({ recurrenceKey }) => recurrenceKey),
      );
      assert.equal(after[0].id, before[0].id);
      const rule = await ruleOf(task.id);
      await list(plan.id);
      assert.deepEqual(await ruleOf(task.id), rule);
    },
  );

  await t.test("the end date stops the series inside the horizon", async () => {
    const plan = await newPlan("Ending");
    const task = await newTask({
      actionPlanId: plan.id,
      recurrence: daily({ endDate: text(plus(4)) }),
    });
    assert.equal((await stored(task.id)).length, 5);
    await prisma.$transaction((tx) =>
      generateOccurrences(tx, alice.id, { id: task.id }, plus(200)),
    );
    assert.equal((await stored(task.id)).length, 5);
  });

  await t.test(
    "a long absence is recovered in bounded and repeatable readings",
    async () => {
      const plan = await newPlan("Absence");
      const task = await newTask({ actionPlanId: plan.id });
      await prisma.taskOccurrence.deleteMany({ where: { taskId: task.id } });
      await rewind(task.id, {
        startDate: plus(-600),
        generatedThrough: null,
      });
      await list(plan.id);
      assert.equal((await stored(task.id)).length, 400);
      await list(plan.id);
      await list(plan.id);
      const rows = await stored(task.id);
      assert.equal(rows.length, 600 + 91);
      assert.equal(text(rows[0].plannedDate), text(plus(-600)));
      assert.equal((await list(plan.id)).items.length, 1);
    },
  );

  await t.test(
    "the list shows the oldest open date and every date stays reachable",
    async () => {
      const plan = await newPlan("List");
      const task = await newTask({ actionPlanId: plan.id });
      const single = await ok("/tasks", "POST", {
        title: "Single",
        actionPlanId: plan.id,
      });
      const rows = await stored(task.id);
      const dates = async (query) =>
        (await list(plan.id, query)).items.map((item) => item.plannedDate);
      assert.deepEqual(await dates(""), [null, text(today())]);

      // A later date opens, changes and receives time without the first one.
      const later = await ok(`/occurrences/${rows[10].id}`, "GET");
      assert.equal(later.plannedDate, text(plus(10)));
      assert.equal(later.previous.id, rows[9].id);
      assert.equal(later.next.id, rows[11].id);
      await prisma.session.create({
        data: {
          ownerId: alice.id,
          occurrenceId: later.id,
          startAt: plus(10),
          endAt: new Date(plus(10).getTime() + 3600000),
          timezone: "UTC",
        },
      });
      assert.equal(
        (await ok(`/occurrences/${later.id}`, "GET")).futureSessions,
        1,
      );
      assert.equal(
        (await ok(`/occurrences/${rows[0].id}`, "GET")).previous,
        null,
      );
      assert.equal(
        (await ok(`/occurrences/${rows[0].id}`, "GET")).futureSessions,
        0,
      );

      for (const [index, status] of [
        [0, "DONE"],
        [1, "DONE"],
        [2, "CANCELLED"],
        [5, "DONE"],
      ])
        await ok(`/occurrences/${rows[index].id}`, "PATCH", {
          version: 1,
          status,
        });
      assert.deepEqual(await dates(""), [null, text(plus(3))]);
      assert.deepEqual(await dates("&status=TODO"), [null, text(plus(3))]);
      assert.deepEqual(await dates("&status=CANCELLED"), [text(plus(2))]);
      const seen = [];
      let cursor = "";
      do {
        const page = await list(plan.id, `&status=DONE&limit=1${cursor}`);
        seen.push(...page.items.map((item) => item.plannedDate));
        cursor = page.nextCursor && `&cursor=${page.nextCursor}`;
      } while (cursor);
      assert.deepEqual(seen, [plus(5), plus(1), plus(0)].map(text));
      const first = await list(plan.id, "&limit=1");
      const second = await list(plan.id, `&limit=1&cursor=${first.nextCursor}`);
      assert.deepEqual(
        [...first.items, ...second.items].map((item) => item.task.id),
        [single.id, task.id],
      );
      assert.equal(second.nextCursor, null);
    },
  );

  await t.test("each date has its own checklist and state", async () => {
    const task = await newTask({ checklist: [{ label: "A" }, { label: "B" }] });
    const [first, second] = await stored(task.id);
    const [item] = task.checklist;
    await ok(`/occurrences/${first.id}/checklist/${item.id}`, "PATCH", {
      version: 1,
      isDone: true,
    });
    await ok(`/occurrences/${first.id}`, "PATCH", {
      version: 2,
      status: "DONE",
    });
    const other = await ok(`/occurrences/${second.id}`, "GET");
    assert.equal(other.status, "TODO");
    assert.equal(other.version, 1);
    assert.deepEqual(
      other.checklist.map(({ isDone }) => isDone),
      [false, false],
    );
  });

  await t.test("another person cannot reach or generate a series", async () => {
    const plan = await newPlan("Private");
    const task = await newTask({ actionPlanId: plan.id });
    const [row] = await stored(task.id);
    await rewind(task.id, { generatedThrough: plus(1) });
    const before = await ruleOf(task.id);
    for (const [path, method, body] of [
      [`/occurrences?actionPlanId=${plan.id}`, "GET"],
      [`/occurrences/${row.id}`, "GET"],
      [`/occurrences/${row.id}`, "PATCH", { version: 1, status: "DONE" }],
      [`/tasks/${task.id}`, "GET"],
      [
        "/tasks",
        "POST",
        { title: "X", actionPlanId: plan.id, recurrence: daily() },
      ],
    ])
      assert.equal((await call(path, method, bob.cookie, body)).status, 404);
    await ok("/occurrences?actionPlanId=null", "GET", undefined, bob.cookie);
    assert.deepEqual(await ruleOf(task.id), before);
    assert.equal(
      (await call(`/occurrences?actionPlanId=${plan.id}`)).status,
      401,
    );
  });

  await t.test(
    "restoring a task, plan or project skips the archived period",
    async () => {
      const setStatus = async (path, status) => {
        const { version } = await ok(path, "GET");
        await ok(path, "PATCH", { version, status });
      };
      const cases = {
        task: ({ task }) => ({
          archive: () =>
            ok(`/tasks/${task.id}`, "PATCH", { version: 1, archived: true }),
          restore: () =>
            ok(`/tasks/${task.id}`, "PATCH", { version: 2, archived: false }),
        }),
        plan: ({ plan }) => ({
          archive: () => setStatus(`/plans/${plan.id}`, "ARCHIVED"),
          restore: () => setStatus(`/plans/${plan.id}`, "ACTIVE"),
        }),
        project: ({ parent }) => ({
          archive: () => setStatus(`/projects/${parent.id}`, "ARCHIVED"),
          restore: () => setStatus(`/projects/${parent.id}`, "ACTIVE"),
        }),
      };
      for (const [name, actions] of Object.entries(cases)) {
        const parent = await ok("/projects", "POST", { title: `P ${name}` });
        const plan = await newPlan(name, parent.id);
        const task = await newTask({ actionPlanId: plan.id });
        const { archive, restore } = actions({ parent, plan, task });
        await archive();
        const paused = await ruleOf(task.id);
        assert.deepEqual(paused.pausedOn, today(), name);
        // Nothing is generated while archived, whatever the filter.
        await rewind(task.id, { generatedThrough: plus(-31) });
        await prisma.taskOccurrence.deleteMany({
          where: { taskId: task.id, plannedDate: { gt: plus(2) } },
        });
        for (const state of ["active", "archived", "all"])
          await list(plan.id, `&state=${state}`);
        assert.equal((await stored(task.id)).length, 3, name);

        // As if archived 30 days ago, with dates created before that.
        await rewind(task.id, { pausedOn: plus(-30) });
        await prisma.taskOccurrence.createMany({
          data: [-31, -30, -20, -10, -5, -1].map((days) => ({
            ownerId: alice.id,
            taskId: task.id,
            recurrenceKey: text(plus(days)),
            plannedDate: plus(days),
            dueDate: plus(days),
            // Someone worked on this one before archiving.
            ...(days === -10 ? { status: "IN_PROGRESS", version: 2 } : {}),
          })),
        });
        await restore();
        await list(plan.id);
        const past = (await stored(task.id))
          .map(({ plannedDate }) => (plannedDate - today()) / DAY)
          .filter((days) => days < 0);
        assert.deepEqual(past, [-31, -30, -10], name);
        assert.equal((await stored(task.id)).length, 3 + 91, name);
        assert.equal((await ruleOf(task.id)).pausedOn, null);
      }
    },
  );

  await t.test(
    "a series stays paused while something above it is archived",
    async () => {
      const parent = await ok("/projects", "POST", { title: "Nested" });
      const plan = await newPlan("Nested plan", parent.id);
      const task = await newTask({ actionPlanId: plan.id });
      await ok(`/tasks/${task.id}`, "PATCH", { version: 1, archived: true });
      await ok(`/plans/${plan.id}`, "PATCH", {
        version: 1,
        status: "ARCHIVED",
      });
      await ok(`/plans/${plan.id}`, "PATCH", { version: 2, status: "ACTIVE" });
      assert.notEqual((await ruleOf(task.id)).pausedOn, null);
      await ok(`/tasks/${task.id}`, "PATCH", { version: 2, archived: false });
      assert.equal((await ruleOf(task.id)).pausedOn, null);
    },
  );

  await t.test("deleting a project removes its series", async () => {
    const parent = await ok("/projects", "POST", { title: "Gone" });
    const plan = await newPlan("Gone plan", parent.id);
    const task = await newTask({ actionPlanId: plan.id });
    await ok(`/projects/${parent.id}`, "DELETE", {
      version: 1,
      confirmation: "Gone",
    });
    assert.equal((await stored(task.id)).length, 0);
    assert.equal(
      await prisma.recurrenceRule.count({ where: { taskId: task.id } }),
      0,
    );
  });
});
