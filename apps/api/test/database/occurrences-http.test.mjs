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

test("occurrence HTTP contract enforces ownership, transitions and history", async (t) => {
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
  const alice = await login("occurrences-http-alice@example.invalid");
  const bob = await login("occurrences-http-bob@example.invalid");
  async function post(path, body, cookie = alice.cookie) {
    const response = await call(path, "POST", cookie, body);
    assert.equal(response.status, 201, await response.clone().text());
    return response.json();
  }
  const project = await post("/projects", { title: "Project" });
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
  const get = async (id) =>
    (await call(`/occurrences/${id}`, "GET", alice.cookie)).json();
  const patch = (id, body) =>
    call(`/occurrences/${id}`, "PATCH", alice.cookie, body);
  async function move(id, status, fields = {}) {
    const { version } = await get(id);
    const response = await patch(id, { version, status, ...fields });
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
  }
  async function refused(response, message = "Conflict") {
    assert.equal(response.status, 409);
    assert.equal((await response.json()).message, message);
  }
  const history = async (occurrenceId) =>
    (
      await prisma.occurrenceTransition.findMany({
        where: { occurrenceId },
        orderBy: { occurredAt: "asc" },
      })
    ).map(({ fromStatus, toStatus }) => [fromStatus, toStatus]);
  const reserve = (occurrenceId, startHours) =>
    prisma.session.create({
      data: {
        ownerId: alice.id,
        occurrenceId,
        startAt: new Date(Date.now() + startHours * 3600000),
        endAt: new Date(Date.now() + (startHours + 1) * 3600000),
        timezone: "UTC",
      },
    });
  const list = async (query) =>
    (await call(`/occurrences?${query}`, "GET", alice.cookie)).json();
  const statuses = ["TODO", "IN_PROGRESS", "DONE", "CANCELLED"];

  await t.test(
    "every transition follows the approved rules and is recorded once",
    async () => {
      const allowed = {
        TODO: ["IN_PROGRESS", "DONE", "CANCELLED"],
        IN_PROGRESS: ["TODO", "DONE", "CANCELLED"],
        DONE: ["TODO", "IN_PROGRESS"],
        CANCELLED: ["TODO"],
      };
      for (const from of statuses)
        for (const to of statuses) {
          const { occurrence } = await post("/tasks", {
            title: `${from} ${to}`,
          });
          if (from !== "TODO") await move(occurrence.id, from);
          const before = await get(occurrence.id);
          const recorded = await history(occurrence.id);
          const response = await patch(occurrence.id, {
            version: before.version,
            status: to,
          });
          if (allowed[from].includes(to)) {
            assert.equal(response.status, 200, `${from} -> ${to}`);
            const after = await response.json();
            assert.equal(after.status, to);
            assert.equal(after.version, before.version + 1);
            assert.equal(after.completedAt !== null, to === "DONE");
            assert.equal("ownerId" in after, false);
            assert.deepEqual(await history(occurrence.id), [
              ...recorded,
              [from, to],
            ]);
          } else {
            await refused(response, "INVALID_OCCURRENCE_TRANSITION");
            assert.deepEqual(await get(occurrence.id), before);
            assert.deepEqual(await history(occurrence.id), recorded);
          }
        }
    },
  );

  await t.test(
    "reopening clears the completion date and keeps it in history",
    async () => {
      const { id: taskId, occurrence } = await post("/tasks", {
        title: "Cycle",
      });
      const done = await move(occurrence.id, "DONE");
      const open = await move(occurrence.id, "TODO");
      assert.equal(open.completedAt, null);
      const again = await move(occurrence.id, "DONE");
      assert.ok(again.completedAt > done.completedAt);
      const rows = await prisma.occurrenceTransition.findMany({
        where: { occurrenceId: occurrence.id, toStatus: "DONE" },
        orderBy: { occurredAt: "asc" },
      });
      assert.deepEqual(
        rows.map(({ occurredAt }) => occurredAt.toISOString()),
        [done.completedAt, again.completedAt],
      );
      const task = await (
        await call(`/tasks/${taskId}`, "GET", alice.cookie)
      ).json();
      assert.equal(task.version, 1);
      assert.equal(task.occurrence.completedAt, again.completedAt);
    },
  );

  await t.test(
    "a failed history record leaves the state unchanged",
    async () => {
      const { occurrence } = await post("/tasks", { title: "Rollback" });
      const before = await get(occurrence.id);
      await prisma.$executeRaw`CREATE FUNCTION cherry_transition_probe() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Controlled transition failure'; END $$`;
      try {
        await prisma.$executeRaw`CREATE TRIGGER "OccurrenceTransition_probe" BEFORE INSERT ON "OccurrenceTransition" FOR EACH ROW EXECUTE FUNCTION cherry_transition_probe()`;
        assert.equal(
          (await patch(occurrence.id, { version: 1, status: "DONE" })).status,
          500,
        );
      } finally {
        await prisma.$executeRaw`DROP TRIGGER IF EXISTS "OccurrenceTransition_probe" ON "OccurrenceTransition"`;
        await prisma.$executeRaw`DROP FUNCTION cherry_transition_probe()`;
      }
      assert.deepEqual(await get(occurrence.id), before);
      assert.deepEqual(await history(occurrence.id), []);
    },
  );

  await t.test(
    "access requires a session, own origin and own records",
    async () => {
      const { occurrence } = await post("/tasks", { title: "Private" });
      const path = `/occurrences/${occurrence.id}`;
      const body = { version: 1, status: "DONE" };
      assert.equal((await call("/occurrences?actionPlanId=null")).status, 401);
      assert.equal((await call(path, "PATCH", "", body)).status, 401);
      assert.equal(
        (
          await call(
            path,
            "PATCH",
            alice.cookie,
            body,
            "https://foreign.invalid",
          )
        ).status,
        403,
      );
      for (const response of [
        await call(path, "GET", bob.cookie),
        await call(path, "PATCH", bob.cookie, body),
        await patch(randomUUID(), body),
        await call(
          `/occurrences?actionPlanId=${foreignPlan.id}`,
          "GET",
          alice.cookie,
        ),
      ])
        assert.equal(response.status, 404);
      const theirs = await call(
        "/occurrences?actionPlanId=null",
        "GET",
        bob.cookie,
      );
      assert.deepEqual((await theirs.json()).items, []);
      assert.equal(
        (await patch(occurrence.id, { ...body, completedAt: null })).status,
        400,
      );
      assert.equal((await get(occurrence.id)).status, "TODO");
    },
  );

  await t.test("concurrent transitions have a single winner", async () => {
    const { occurrence } = await post("/tasks", { title: "Race" });
    const results = await Promise.all(
      ["DONE", "CANCELLED"].map((status) =>
        patch(occurrence.id, { version: 1, status }),
      ),
    );
    assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);
    assert.equal((await get(occurrence.id)).version, 2);
    assert.equal((await history(occurrence.id)).length, 1);
    await refused(await patch(occurrence.id, { version: 1, status: "TODO" }));
  });

  await t.test(
    "closing confirms future sessions and never changes them",
    async () => {
      const { occurrence } = await post("/tasks", { title: "Scheduled" });
      const sessions = [
        await reserve(occurrence.id, -30),
        await reserve(occurrence.id, -0.5),
        await reserve(occurrence.id, 30),
      ];
      assert.equal((await get(occurrence.id)).futureSessions, 2);
      for (const status of ["DONE", "CANCELLED"]) {
        for (const expected of [undefined, 0, 3])
          await refused(
            await patch(occurrence.id, {
              version: (await get(occurrence.id)).version,
              status,
              ...(expected === undefined
                ? {}
                : { expectedFutureSessions: expected }),
            }),
          );
        await move(occurrence.id, status, { expectedFutureSessions: 2 });
        await move(occurrence.id, "TODO");
      }
      assert.deepEqual(
        await prisma.session.findMany({
          where: { occurrenceId: occurrence.id },
          orderBy: { startAt: "asc" },
        }),
        sessions,
      );
    },
  );

  await t.test(
    "T-10: a finished session never completes the work",
    async () => {
      const { occurrence } = await post("/tasks", { title: "Past session" });
      await reserve(occurrence.id, -60);
      const current = await get(occurrence.id);
      assert.equal(current.status, "TODO");
      assert.equal(current.completedAt, null);
      assert.equal(current.futureSessions, 0);
    },
  );

  await t.test(
    "checklist marks belong to each occurrence and never complete it",
    async () => {
      const task = await post("/tasks", {
        title: "Checklist",
        checklist: [{ label: "A" }, { label: "B" }],
      });
      const other = await post("/tasks", {
        title: "Other",
        checklist: [{ label: "Elsewhere" }],
      });
      const { id } = task.occurrence;
      const [a, b] = task.checklist;
      const mark = (occurrenceId, itemId, body, cookie = alice.cookie) =>
        call(
          `/occurrences/${occurrenceId}/checklist/${itemId}`,
          "PATCH",
          cookie,
          body,
        );
      const marks = async (occurrenceId) =>
        (await get(occurrenceId)).checklist.map(({ isDone }) => isDone);
      assert.deepEqual(task.occurrence.checklist, [
        { id: a.id, isDone: false },
        { id: b.id, isDone: false },
      ]);
      const second = await prisma.taskOccurrence.create({
        data: {
          ownerId: alice.id,
          taskId: task.id,
          recurrenceKey: "2028-01-01",
        },
      });

      for (const [index, item] of [a, b].entries())
        assert.equal(
          (await mark(id, item.id, { version: index + 1, isDone: true }))
            .status,
          200,
        );
      const full = await get(id);
      assert.deepEqual(await marks(id), [true, true]);
      assert.deepEqual(await marks(second.id), [false, false]);
      assert.equal(full.status, "TODO");
      assert.equal(full.completedAt, null);
      assert.equal(full.version, 3);
      assert.deepEqual(await history(id), []);

      for (const response of [
        await mark(id, other.checklist[0].id, { version: 3, isDone: true }),
        await mark(id, a.id, { version: 3, isDone: false }, bob.cookie),
      ])
        assert.equal(response.status, 404);
      const race = await Promise.all(
        [a, b].map((item) => mark(id, item.id, { version: 3, isDone: false })),
      );
      assert.deepEqual(race.map(({ status }) => status).sort(), [200, 409]);
      assert.equal((await marks(id)).filter(Boolean).length, 1);

      const before = await marks(id);
      for (const status of ["DONE", "CANCELLED"]) {
        const closed = await move(id, status);
        await refused(
          await mark(id, a.id, { version: closed.version, isDone: true }),
          "OCCURRENCE_CLOSED",
        );
        assert.deepEqual(await marks(id), before);
        await move(id, "TODO");
      }
      assert.deepEqual(await marks(second.id), [false, false]);
    },
  );

  await t.test(
    "archiving a task and cancelling its occurrence stay independent",
    async () => {
      const parent = await post(`/projects/${project.id}/plans`, {
        title: "Independent",
      });
      const task = await post("/tasks", {
        title: "Cancelled",
        actionPlanId: parent.id,
      });
      const { id } = task.occurrence;
      const cancelled = await move(id, "CANCELLED");
      assert.equal(cancelled.task.archivedAt, null);
      const ids = async (query) =>
        (await list(`actionPlanId=${parent.id}&${query}`)).items.map(
          (item) => item.id,
        );
      assert.deepEqual(await ids("state=active"), [id]);
      assert.deepEqual(await ids("state=archived"), []);

      const archive = async (version, archived) =>
        assert.equal(
          (
            await call(`/tasks/${task.id}`, "PATCH", alice.cookie, {
              version,
              archived,
            })
          ).status,
          200,
        );
      await archive(1, true);
      const archived = await get(id);
      assert.equal(archived.status, "CANCELLED");
      assert.equal(archived.version, cancelled.version);
      assert.deepEqual(await ids("state=active&status=CANCELLED"), []);
      assert.deepEqual(await ids("state=archived&status=CANCELLED"), [id]);
      assert.deepEqual(await ids("state=archived&status=TODO"), []);
      await refused(
        await patch(id, { version: archived.version, status: "TODO" }),
      );
      await archive(2, false);
      assert.equal((await get(id)).status, "CANCELLED");
      assert.equal((await history(id)).length, 1);
    },
  );

  await t.test(
    "archived plans and projects freeze states and deletion removes history",
    async () => {
      const parent = await post("/projects", { title: "Frozen" });
      const parentPlan = await post(`/projects/${parent.id}/plans`, {
        title: "Frozen plan",
      });
      const { occurrence } = await post("/tasks", {
        title: "Frozen task",
        actionPlanId: parentPlan.id,
      });
      const { version } = await move(occurrence.id, "IN_PROGRESS");
      const status = async (path, version, value) =>
        assert.equal(
          (await call(path, "PATCH", alice.cookie, { version, status: value }))
            .status,
          200,
        );
      const frozen = async () => {
        await refused(await patch(occurrence.id, { version, status: "DONE" }));
        assert.equal(
          (await list(`actionPlanId=${parentPlan.id}`)).items[0].status,
          "IN_PROGRESS",
        );
      };
      await status(`/plans/${parentPlan.id}`, 1, "ARCHIVED");
      await frozen();
      await status(`/plans/${parentPlan.id}`, 2, "ACTIVE");
      await status(`/projects/${parent.id}`, 1, "ARCHIVED");
      await frozen();
      const removed = await call(
        `/projects/${parent.id}`,
        "DELETE",
        alice.cookie,
        { version: 2, confirmation: "Frozen" },
      );
      assert.equal(removed.status, 200);
      assert.deepEqual(await history(occurrence.id), []);
    },
  );

  await t.test(
    "filtered pages are complete, newest first and scoped",
    async () => {
      const parent = await post(`/projects/${project.id}/plans`, {
        title: "Paged",
      });
      const done = [];
      for (let index = 0; index < 6; index++) {
        const { occurrence } = await post("/tasks", {
          title: `T${index}`,
          actionPlanId: parent.id,
        });
        if (index % 2 === 0) {
          await move(occurrence.id, "DONE");
          done.unshift(occurrence.id);
        }
      }
      const seen = [];
      let cursor = null;
      do {
        const page = await list(
          `actionPlanId=${parent.id}&status=DONE&limit=2${cursor ? `&cursor=${cursor}` : ""}`,
        );
        seen.push(...page.items.map(({ id }) => id));
        cursor = page.nextCursor;
        if (cursor)
          assert.equal(
            (
              await call(
                `/occurrences?actionPlanId=${parent.id}&status=TODO&cursor=${cursor}`,
                "GET",
                alice.cookie,
              )
            ).status,
            400,
          );
      } while (cursor);
      assert.deepEqual(seen, done);
      assert.equal((await list(`actionPlanId=${parent.id}`)).items.length, 6);
    },
  );
});
