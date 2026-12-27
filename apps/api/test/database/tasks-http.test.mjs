import "reflect-metadata";
import assert from "node:assert/strict";
import process from "node:process";
import { randomBytes, randomUUID } from "node:crypto";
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

if (process.env.CHERRY_DATABASE_TESTS !== "isolated")
  throw new Error("Use test:database.");

test("task HTTP contract enforces ownership, atomic occurrences and preserved history", async (t) => {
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
  const call = (
    path,
    method = "GET",
    cookie = "",
    body,
    origin = config.origin,
  ) =>
    globalThis.fetch(`${base}${path}`, {
      method,
      headers: { origin, cookie, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  async function login(email) {
    assert.equal(
      (await call("/auth/email/request", "POST", "", { email })).status,
      202,
    );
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
  const alice = await login("tasks-http-alice@example.invalid");
  const bob = await login("tasks-http-bob@example.invalid");
  async function post(path, body, cookie = alice.cookie) {
    const response = await call(path, "POST", cookie, body);
    assert.equal(response.status, 201, await response.clone().text());
    return response.json();
  }
  const get = async (id) =>
    (await call(`/tasks/${id}`, "GET", alice.cookie)).json();
  const patch = (id, body) => call(`/tasks/${id}`, "PATCH", alice.cookie, body);
  async function change(task, fields) {
    const response = await patch(task.id, { version: task.version, ...fields });
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
  }
  const list = async (query) =>
    (await call(`/tasks?${query}`, "GET", alice.cookie)).json();
  const project = await post("/projects", { title: "Project" });
  const plan = await post(`/projects/${project.id}/plans`, { title: "Plan" });
  const foreignProject = await post(
    "/projects",
    { title: "Foreign" },
    bob.cookie,
  );
  const foreignPlan = await post(
    `/projects/${foreignProject.id}/plans`,
    { title: "Foreign plan" },
    bob.cookie,
  );

  await t.test(
    "a task is created with its single occurrence and checklist",
    async () => {
      const task = await post("/tasks", {
        title: "  Study  ",
        actionPlanId: plan.id,
        notes: "Notes",
        dueDate: "2028-02-29",
        priority: "HIGH",
        estimateMinutes: 15,
        checklist: [{ label: "Read" }, { label: "Write" }],
      });
      assert.equal(task.title, "Study");
      assert.equal(task.actionPlanId, plan.id);
      assert.equal(task.dueDate, "2028-02-29");
      assert.equal(task.priority, "HIGH");
      assert.equal(task.estimateMinutes, 15);
      assert.equal(task.version, 1);
      assert.equal("ownerId" in task, false);
      assert.deepEqual(
        task.checklist.map(({ label, position }) => [label, position]),
        [
          ["Read", 0],
          ["Write", 1],
        ],
      );
      assert.equal(task.occurrence.status, "TODO");
      assert.equal(task.occurrence.dueDate, "2028-02-29");
      assert.equal(task.occurrence.completedAt, null);
      const stored = await prisma.taskOccurrence.findMany({
        where: { taskId: task.id },
      });
      assert.equal(stored.length, 1);
      assert.equal(stored[0].recurrenceKey, "single");
      assert.equal(stored[0].ownerId, alice.id);

      const inbox = await post("/tasks", { title: "Captured" });
      assert.equal(inbox.actionPlanId, null);
      assert.deepEqual(
        (await list("actionPlanId=null")).items.map(({ id }) => id),
        [inbox.id],
      );
      assert.deepEqual(
        (await list(`actionPlanId=${plan.id}`)).items.map(({ id }) => id),
        [task.id],
      );
    },
  );

  await t.test("a failed occurrence leaves no task behind", async () => {
    await prisma.$executeRaw`CREATE FUNCTION cherry_occurrence_probe() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Controlled occurrence failure'; END $$`;
    try {
      await prisma.$executeRaw`CREATE TRIGGER "TaskOccurrence_probe" BEFORE INSERT ON "TaskOccurrence" FOR EACH ROW EXECUTE FUNCTION cherry_occurrence_probe()`;
      assert.equal(
        (
          await call("/tasks", "POST", alice.cookie, {
            title: "Must roll back",
          })
        ).status,
        500,
      );
    } finally {
      await prisma.$executeRaw`DROP TRIGGER IF EXISTS "TaskOccurrence_probe" ON "TaskOccurrence"`;
      await prisma.$executeRaw`DROP FUNCTION cherry_occurrence_probe()`;
    }
    assert.equal(
      await prisma.task.count({ where: { title: "Must roll back" } }),
      0,
    );
  });

  await t.test(
    "access requires a session, own origin and own records",
    async () => {
      const task = await post("/tasks", {
        title: "Private",
        checklist: [{ label: "Own item" }],
      });
      const theirs = await post(
        "/tasks",
        { title: "Theirs", checklist: [{ label: "Foreign item" }] },
        bob.cookie,
      );
      assert.equal((await call("/tasks?actionPlanId=null")).status, 401);
      assert.equal(
        (
          await call(
            `/tasks/${task.id}`,
            "PATCH",
            alice.cookie,
            { version: 1, title: "CSRF" },
            "https://foreign.invalid",
          )
        ).status,
        403,
      );
      for (const response of [
        await call(`/tasks/${task.id}`, "GET", bob.cookie),
        await call(`/tasks/${task.id}`, "PATCH", bob.cookie, {
          version: 1,
          title: "Stolen",
        }),
        await call(`/tasks/${randomUUID()}`, "GET", alice.cookie),
        await call("/tasks", "POST", alice.cookie, {
          title: "Misplaced",
          actionPlanId: foreignPlan.id,
        }),
        await call(
          `/tasks?actionPlanId=${foreignPlan.id}`,
          "GET",
          alice.cookie,
        ),
        await patch(task.id, {
          version: 1,
          checklist: [{ id: theirs.checklist[0].id, label: "Stolen item" }],
        }),
      ])
        assert.equal(response.status, 404);
      for (const body of [
        { version: 1, ownerId: bob.id },
        { version: 1, actionPlanId: plan.id },
        { version: 1, status: "DONE" },
      ])
        assert.equal((await patch(task.id, body)).status, 400);
      assert.deepEqual(await get(task.id), { ...task, futureSessions: 0 });
      assert.equal(
        (
          await prisma.checklistItem.findFirstOrThrow({
            where: { id: theirs.checklist[0].id },
          })
        ).label,
        "Foreign item",
      );
    },
  );

  await t.test(
    "editing keeps identity and only moves the due date of open occurrences",
    async () => {
      const task = await post("/tasks", {
        title: "Edit",
        dueDate: "2028-01-10",
      });
      const edited = await change(task, {
        title: "Edited",
        dueDate: "2028-01-20",
      });
      assert.equal(edited.id, task.id);
      assert.equal(edited.version, 2);
      assert.equal(edited.occurrence.id, task.occurrence.id);
      assert.equal(edited.occurrence.dueDate, "2028-01-20");
      assert.equal(edited.occurrence.version, 2);
      const renamed = await change(edited, { title: "Only renamed" });
      assert.deepEqual(renamed.occurrence, edited.occurrence);
      await prisma.taskOccurrence.update({
        where: { id: task.occurrence.id },
        data: { status: "DONE", completedAt: new Date() },
      });
      const late = await change(renamed, { dueDate: null });
      assert.equal(late.dueDate, null);
      assert.equal(late.occurrence.dueDate, "2028-01-20");
      assert.equal(late.occurrence.status, "DONE");
    },
  );

  await t.test("concurrent edits have a single winner", async () => {
    const task = await post("/tasks", { title: "Race" });
    const results = await Promise.all(
      ["First", "Second"].map((title) => patch(task.id, { version: 1, title })),
    );
    assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);
    assert.equal((await get(task.id)).version, 2);
    assert.equal(
      await prisma.taskOccurrence.count({ where: { taskId: task.id } }),
      1,
    );
  });

  await t.test(
    "checklist edits keep item identity and protect recorded history",
    async () => {
      const task = await post("/tasks", {
        title: "Checklist",
        checklist: [{ label: "A" }, { label: "B" }, { label: "C" }],
      });
      const [a, b, c] = task.checklist;
      const next = await change(task, {
        checklist: [
          { id: c.id, label: "C" },
          { label: "New" },
          { id: a.id, label: "A renamed" },
        ],
      });
      assert.deepEqual(
        next.checklist.map(({ label }) => label),
        ["C", "New", "A renamed"],
      );
      assert.equal(next.checklist[0].id, c.id);
      assert.equal(next.checklist[2].id, a.id);
      assert.equal(
        await prisma.checklistItem.count({ where: { id: b.id } }),
        0,
      );
      const state = (checklistItemId, isDone) =>
        prisma.checklistItemState.create({
          data: {
            ownerId: alice.id,
            taskId: task.id,
            occurrenceId: task.occurrence.id,
            checklistItemId,
            isDone,
          },
        });
      await state(c.id, true);
      await state(a.id, false);
      const marked = await get(task.id);
      assert.deepEqual(
        marked.occurrence.checklist.map(({ isDone }) => isDone),
        [true, false, false],
      );
      const refused = await patch(task.id, {
        version: next.version,
        title: "Must not change",
        checklist: [],
      });
      assert.equal(refused.status, 409);
      assert.equal(
        (await refused.json()).message,
        "CHECKLIST_ITEM_HAS_HISTORY",
      );
      assert.deepEqual(await get(task.id), marked);
      const kept = await change(next, {
        checklist: [{ id: c.id, label: "C" }],
      });
      assert.deepEqual(
        kept.checklist.map(({ id }) => id),
        [c.id],
      );
      assert.equal(
        await prisma.checklistItemState.count({ where: { taskId: task.id } }),
        1,
      );
    },
  );

  await t.test(
    "archiving confirms future sessions and preserves every record",
    async () => {
      const task = await post("/tasks", { title: "Archive" });
      const session = await prisma.session.create({
        data: {
          ownerId: alice.id,
          occurrenceId: task.occurrence.id,
          startAt: new Date(Date.now() + 3600000),
          endAt: new Date(Date.now() + 7200000),
          timezone: "UTC",
        },
      });
      assert.equal((await get(task.id)).futureSessions, 1);
      for (const expected of [undefined, 0, 2])
        assert.equal(
          (
            await patch(task.id, {
              version: 1,
              archived: true,
              ...(expected === undefined
                ? {}
                : { expectedFutureSessions: expected }),
            })
          ).status,
          409,
        );
      const archived = await change(task, {
        archived: true,
        expectedFutureSessions: 1,
      });
      assert.ok(archived.archivedAt);
      assert.deepEqual(archived.occurrence, task.occurrence);
      assert.deepEqual(
        await prisma.session.findUniqueOrThrow({ where: { id: session.id } }),
        session,
      );
      const ids = async (state) =>
        (await list(`actionPlanId=null&state=${state}`)).items.map(
          ({ id }) => id,
        );
      assert.equal((await ids("active")).includes(task.id), false);
      assert.deepEqual(await ids("archived"), [task.id]);
      assert.equal((await ids("all")).includes(task.id), true);
      const restored = await change(archived, { archived: false });
      assert.equal(restored.archivedAt, null);
      assert.deepEqual(restored.occurrence, task.occurrence);
    },
  );

  await t.test(
    "archived plans and projects keep tasks readable but frozen",
    async () => {
      const parent = await post("/projects", { title: "Frozen" });
      const parentPlan = await post(`/projects/${parent.id}/plans`, {
        title: "Frozen plan",
      });
      const task = await post("/tasks", {
        title: "Frozen task",
        actionPlanId: parentPlan.id,
      });
      const frozen = async () => {
        assert.equal(
          (await patch(task.id, { version: 1, title: "Changed" })).status,
          409,
        );
        assert.equal(
          (
            await call("/tasks", "POST", alice.cookie, {
              title: "Late",
              actionPlanId: parentPlan.id,
            })
          ).status,
          409,
        );
        assert.deepEqual((await list(`actionPlanId=${parentPlan.id}`)).items, [
          task,
        ]);
      };
      const status = async (path, version, value) => {
        const response = await call(path, "PATCH", alice.cookie, {
          version,
          status: value,
        });
        assert.equal(response.status, 200);
      };
      await status(`/plans/${parentPlan.id}`, 1, "ARCHIVED");
      await frozen();
      await status(`/plans/${parentPlan.id}`, 2, "ACTIVE");
      await status(`/projects/${parent.id}`, 1, "ARCHIVED");
      await frozen();
      assert.equal(await prisma.task.count({ where: { title: "Late" } }), 0);

      const removed = await call(
        `/projects/${parent.id}`,
        "DELETE",
        alice.cookie,
        { version: 2, confirmation: "Frozen" },
      );
      assert.equal(removed.status, 200);
      assert.equal(await prisma.task.count({ where: { id: task.id } }), 0);
      assert.equal(
        await prisma.taskOccurrence.count({ where: { taskId: task.id } }),
        0,
      );
    },
  );

  await t.test(
    "plans with archived tasks still cannot be deleted",
    async () => {
      const parent = await post(`/projects/${project.id}/plans`, {
        title: "With archived task",
      });
      const task = await post("/tasks", {
        title: "Archived history",
        actionPlanId: parent.id,
      });
      await change(task, { archived: true });
      const refused = await call(
        `/plans/${parent.id}?version=${parent.version}`,
        "DELETE",
        alice.cookie,
      );
      assert.equal(refused.status, 409);
      assert.equal((await refused.json()).message, "PLAN_HAS_TASKS");
    },
  );

  await t.test("pages are complete, newest first and scoped", async () => {
    const parent = await post(`/projects/${project.id}/plans`, {
      title: "Paged",
    });
    const created = [];
    for (let index = 0; index < 5; index++)
      created.unshift(
        (await post("/tasks", { title: `T${index}`, actionPlanId: parent.id }))
          .id,
      );
    const seen = [];
    let cursor = null;
    do {
      const page = await list(
        `actionPlanId=${parent.id}&limit=2${cursor ? `&cursor=${cursor}` : ""}`,
      );
      seen.push(...page.items.map(({ id }) => id));
      cursor = page.nextCursor;
      if (cursor)
        assert.equal(
          (
            await call(
              `/tasks?actionPlanId=null&cursor=${cursor}`,
              "GET",
              alice.cookie,
            )
          ).status,
          400,
        );
    } while (cursor);
    assert.deepEqual(seen, created);
  });
});
