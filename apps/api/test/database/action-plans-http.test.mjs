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

test("action plan HTTP foundation enforces ownership, explicit state and concurrent ordering", async (t) => {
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
  const alice = await login("plans-http-alice@example.invalid");
  const bob = await login("plans-http-bob@example.invalid");
  async function post(path, body, cookie = alice.cookie) {
    const response = await call(path, "POST", cookie, body);
    assert.equal(response.status, 201, await response.clone().text());
    return response.json();
  }
  const project = await post("/projects", { title: "Own project" });
  const other = await post("/projects", { title: "Other own project" });
  const foreign = await post(
    "/projects",
    { title: "Foreign project" },
    bob.cookie,
  );
  const plan = await post(`/projects/${project.id}/plans`, {
    title: "  Study  ",
    description: " ",
    startDate: "2028-02",
    dueDate: "2028-02-29",
    status: "PLANNED",
  });
  const get = async (id) =>
    (await call(`/plans/${id}`, "GET", alice.cookie)).json();
  const patch = async (id, body) =>
    call(`/plans/${id}`, "PATCH", alice.cookie, body);

  await t.test(
    "protected endpoints and parent/child ownership never trust input owner or project IDs",
    async () => {
      assert.equal(plan.title, "Study");
      assert.equal(plan.description, null);
      assert.equal(plan.startDate, "2028-02");
      assert.equal(plan.dueDate, "2028-02-29");
      assert.equal(plan.status, "PLANNED");
      assert.equal(plan.projectId, project.id);
      assert.equal("ownerId" in plan, false);
      assert.equal("startPrecision" in plan, false);
      assert.equal((await get(plan.id)).futureSessions, 0);
      assert.equal((await call(`/projects/${project.id}/plans`)).status, 401);
      assert.equal(
        (
          await call(
            `/plans/${plan.id}`,
            "PATCH",
            alice.cookie,
            { version: 1, title: "CSRF" },
            "https://foreign.invalid",
          )
        ).status,
        403,
      );
      for (const path of [`/plans/${plan.id}`, `/projects/${project.id}/plans`])
        assert.equal((await call(path, "GET", bob.cookie)).status, 404);
      assert.equal(
        (
          await call(`/plans/${plan.id}`, "PATCH", bob.cookie, {
            version: 1,
            title: "Stolen",
          })
        ).status,
        404,
      );
      assert.equal(
        (
          await call(`/projects/${foreign.id}/plans`, "POST", alice.cookie, {
            title: "Foreign",
          })
        ).status,
        404,
      );
      assert.equal(
        (await call(`/plans/${randomUUID()}`, "GET", alice.cookie)).status,
        404,
      );
      assert.equal(
        (await call("/plans/invalid", "GET", alice.cookie)).status,
        400,
      );
      for (const field of [
        { ownerId: bob.id },
        { projectId: other.id },
        { position: 7 },
      ]) {
        assert.equal(
          (await patch(plan.id, { version: 1, ...field })).status,
          400,
        );
        assert.equal(
          (
            await call(`/projects/${project.id}/plans`, "POST", alice.cookie, {
              title: "Forged",
              ...field,
            })
          ).status,
          400,
        );
      }
    },
  );

  await t.test(
    "partial edits validate the resulting civil interval and keep explicit status",
    async () => {
      const before = await get(plan.id);
      assert.equal(
        (
          await patch(plan.id, {
            version: before.version,
            startDate: "2028-03",
          })
        ).status,
        400,
      );
      assert.equal((await get(plan.id)).version, before.version);
      const edited = await patch(plan.id, {
        version: before.version,
        description: "Updated",
        dueDate: "2028-03",
      });
      assert.equal(edited.status, 200);
      const result = await edited.json();
      assert.equal(result.startDate, "2028-02");
      assert.equal(result.dueDate, "2028-03");
      assert.equal(result.status, "PLANNED");
      assert.equal(
        (await patch(plan.id, { version: before.version, title: "Stale" }))
          .status,
        409,
      );
      assert.equal(
        (
          await patch(plan.id, {
            version: result.version,
            startDate: null,
            dueDate: null,
            status: "PAUSED",
          })
        ).status,
        200,
      );
      assert.equal((await get(plan.id)).startDate, null);
    },
  );

  await t.test(
    "stable pagination is scoped to project and status, without fabricated metrics",
    async () => {
      const archived = await post(`/projects/${project.id}/plans`, {
        title: "Archived",
      });
      assert.equal(
        (
          await patch(archived.id, {
            version: archived.version,
            status: "ARCHIVED",
          })
        ).status,
        200,
      );
      await post(`/projects/${project.id}/plans`, { title: "Third" });
      const first = await (
        await call(`/projects/${project.id}/plans?limit=1`, "GET", alice.cookie)
      ).json();
      assert.equal(first.items.length, 1);
      assert.ok(first.nextCursor);
      const second = await (
        await call(
          `/projects/${project.id}/plans?limit=1&cursor=${first.nextCursor}`,
          "GET",
          alice.cookie,
        )
      ).json();
      assert.notEqual(first.items[0].id, second.items[0].id);
      assert.equal(
        (
          await call(
            `/projects/${other.id}/plans?cursor=${first.nextCursor}`,
            "GET",
            alice.cookie,
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await call(
            `/projects/${project.id}/plans?status=all&cursor=${first.nextCursor}`,
            "GET",
            alice.cookie,
          )
        ).status,
        400,
      );
      const current = await (
        await call(`/projects/${project.id}/plans`, "GET", alice.cookie)
      ).json();
      assert.equal(
        current.items.some((item) => item.id === archived.id),
        false,
      );
      const history = await (
        await call(
          `/projects/${project.id}/plans?status=ARCHIVED`,
          "GET",
          alice.cookie,
        )
      ).json();
      assert.equal(history.items[0].id, archived.id);
      assert.equal("total" in current, false);
      assert.equal(
        (await call(`/projects/${foreign.id}/plans`, "GET", alice.cookie))
          .status,
        404,
      );
    },
  );

  await t.test(
    "ordering is versioned, deterministic and cannot cross project boundaries",
    async () => {
      const parent = await post("/projects", { title: "Ordering" });
      const a = await post(`/projects/${parent.id}/plans`, { title: "A" });
      const b = await post(`/projects/${parent.id}/plans`, { title: "B" });
      const c = await post(`/projects/${parent.id}/plans`, { title: "C" });
      const move = (body) =>
        call(`/projects/${parent.id}/plans/order`, "PATCH", alice.cookie, body);
      const input = {
        id: c.id,
        version: c.version,
        targetId: a.id,
        targetVersion: a.version,
        placement: "before",
      };
      assert.equal((await move({ ...input, targetId: plan.id })).status, 404);
      assert.equal((await move(input)).status, 200);
      assert.equal((await move(input)).status, 409);
      const ordered = await (
        await call(`/projects/${parent.id}/plans`, "GET", alice.cookie)
      ).json();
      assert.deepEqual(
        ordered.items.map((row) => row.id),
        [c.id, a.id, b.id],
      );
      assert.deepEqual(
        ordered.items.map((row) => row.position),
        [0, 1, 2],
      );
      const beforeArchive = await get(a.id);
      assert.equal(
        (
          await patch(a.id, {
            version: beforeArchive.version,
            status: "ARCHIVED",
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await move({
            id: a.id,
            version: (await get(a.id)).version,
            targetId: b.id,
            targetVersion: (await get(b.id)).version,
            placement: "before",
          })
        ).status,
        404,
      );
      assert.equal(
        (
          await patch(a.id, {
            version: (await get(a.id)).version,
            status: "ACTIVE",
          })
        ).status,
        200,
      );
      const restored = await get(a.id);
      assert.ok(restored.position > (await get(b.id)).position);
      // Legacy positions can tie; cursors must still be stable by ID.
      await prisma.actionPlan.updateMany({
        where: { projectId: parent.id },
        data: { position: 0 },
      });
      const tied = await (
        await call(`/projects/${parent.id}/plans`, "GET", alice.cookie)
      ).json();
      assert.deepEqual(
        tied.items.map((row) => row.id),
        [a.id, b.id, c.id].sort(),
      );
      await prisma.actionPlan.updateMany({
        where: { projectId: parent.id },
        data: { position: 2147483647 },
      });
      const appended = await post(`/projects/${parent.id}/plans`, {
        title: "Append after normalization",
      });
      assert.equal(appended.position, 3);
    },
  );

  await t.test(
    "archive reviews future sessions while preserving tasks and their history",
    async () => {
      const task = await prisma.task.create({
        data: {
          ownerId: alice.id,
          actionPlanId: plan.id,
          title: "Existing task",
        },
      });
      const occurrence = await prisma.taskOccurrence.create({
        data: { ownerId: alice.id, taskId: task.id, recurrenceKey: "single" },
      });
      const startAt = new Date(Date.now() + 86400000);
      const session = await prisma.session.create({
        data: {
          ownerId: alice.id,
          occurrenceId: occurrence.id,
          startAt,
          endAt: new Date(startAt.getTime() + 1800000),
          timezone: "UTC",
        },
      });
      const before = await get(plan.id);
      assert.equal(before.futureSessions, 1);
      assert.equal(
        (await patch(plan.id, { version: before.version, status: "ARCHIVED" }))
          .status,
        409,
      );
      assert.equal(
        (
          await patch(plan.id, {
            version: before.version,
            status: "ARCHIVED",
            expectedFutureSessions: 0,
          })
        ).status,
        409,
      );
      assert.equal(
        (
          await patch(plan.id, {
            version: before.version,
            status: "ARCHIVED",
            expectedFutureSessions: 1,
          })
        ).status,
        200,
      );
      assert.deepEqual(
        await prisma.session.findUniqueOrThrow({ where: { id: session.id } }),
        session,
      );
      assert.deepEqual(
        await prisma.task.findUniqueOrThrow({ where: { id: task.id } }),
        task,
      );
      assert.deepEqual(
        await prisma.taskOccurrence.findUniqueOrThrow({
          where: { id: occurrence.id },
        }),
        occurrence,
      );
      assert.equal(
        (
          await patch(plan.id, {
            version: (await get(plan.id)).version,
            status: "COMPLETED",
          })
        ).status,
        200,
      );
      assert.equal((await get(plan.id)).status, "COMPLETED");
    },
  );

  await t.test(
    "an archived project keeps plans readable and blocks every plan mutation",
    async () => {
      const parent = await post("/projects", { title: "Archived parent" });
      const a = await post(`/projects/${parent.id}/plans`, {
        title: "Before archive",
      });
      const b = await post(`/projects/${parent.id}/plans`, { title: "Target" });
      assert.equal(
        (await patch(b.id, { version: b.version, status: "ARCHIVED" })).status,
        200,
      );
      assert.equal(
        (
          await call(`/projects/${parent.id}`, "PATCH", alice.cookie, {
            version: parent.version,
            status: "ARCHIVED",
          })
        ).status,
        200,
      );
      assert.equal(
        (await call(`/projects/${parent.id}/plans`, "GET", alice.cookie))
          .status,
        200,
      );
      assert.equal(
        (await call(`/plans/${a.id}`, "GET", alice.cookie)).status,
        200,
      );
      assert.equal(
        (
          await call(`/projects/${parent.id}/plans`, "POST", alice.cookie, {
            title: "Blocked",
          })
        ).status,
        409,
      );
      for (const change of [
        { title: "Blocked" },
        { status: "ARCHIVED" },
        { startDate: null },
      ])
        assert.equal(
          (await patch(a.id, { version: a.version, ...change })).status,
          409,
        );
      assert.equal(
        (
          await call(
            `/projects/${parent.id}/plans/order`,
            "PATCH",
            alice.cookie,
            {
              id: a.id,
              version: a.version,
              targetId: b.id,
              targetVersion: b.version,
              placement: "after",
            },
          )
        ).status,
        409,
      );
      assert.equal((await get(a.id)).version, a.version);
      assert.equal(
        (
          await patch(b.id, {
            version: (await get(b.id)).version,
            status: "ACTIVE",
          })
        ).status,
        409,
      );
    },
  );

  await t.test(
    "concurrent edits admit one version; creates assign distinct ordered positions",
    async () => {
      const parent = await post("/projects", { title: "Concurrency" });
      const a = await post(`/projects/${parent.id}/plans`, { title: "A" });
      const edits = await Promise.all(
        ["First", "Second"].map((title) =>
          patch(a.id, { version: a.version, title }),
        ),
      );
      assert.deepEqual(
        edits.map((response) => response.status).sort(),
        [200, 409],
      );
      const created = await Promise.all(
        ["B", "C"].map((title) =>
          post(`/projects/${parent.id}/plans`, { title }),
        ),
      );
      assert.deepEqual(created.map((row) => row.position).sort(), [1, 2]);
      const before = await get(a.id);
      const competing = await Promise.all([
        call(`/projects/${parent.id}/plans/order`, "PATCH", alice.cookie, {
          id: before.id,
          version: before.version,
          targetId: created[1].id,
          targetVersion: created[1].version,
          placement: "after",
        }),
        patch(a.id, { version: before.version, title: "Racing edit" }),
      ]);
      assert.deepEqual(
        competing.map((response) => response.status).sort(),
        [200, 409],
      );
    },
  );

  await t.test(
    "project archive and plan creation serialize without leaving a write after archive",
    async () => {
      const parent = await post("/projects", { title: "Parent race" });
      const results = await Promise.all([
        call(`/projects/${parent.id}`, "PATCH", alice.cookie, {
          version: parent.version,
          status: "ARCHIVED",
        }),
        call(`/projects/${parent.id}/plans`, "POST", alice.cookie, {
          title: "Racing creation",
        }),
      ]);
      assert.equal(results[0].status, 200);
      assert.ok([201, 409].includes(results[1].status));
      assert.equal(
        (
          await call(`/projects/${parent.id}/plans`, "POST", alice.cookie, {
            title: "After archive",
          })
        ).status,
        409,
      );
      assert.equal(
        await prisma.actionPlan.count({ where: { projectId: parent.id } }),
        results[1].status === 201 ? 1 : 0,
      );
    },
  );

  await t.test(
    "failed reordering rolls back every position and version",
    async () => {
      const parent = await post("/projects", { title: "Order rollback" });
      const a = await post(`/projects/${parent.id}/plans`, {
        title: "Rollback order victim",
      });
      await post(`/projects/${parent.id}/plans`, { title: "Middle" });
      const c = await post(`/projects/${parent.id}/plans`, {
        title: "First write must roll back",
      });
      const snapshot = () =>
        prisma.actionPlan.findMany({
          where: { projectId: parent.id },
          orderBy: { id: "asc" },
        });
      const before = await snapshot();
      await prisma.$executeRaw`CREATE FUNCTION cherry_plan_order_rollback_probe() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF OLD.title = 'Rollback order victim' AND OLD.position <> NEW.position THEN RAISE EXCEPTION 'Controlled order failure'; END IF; RETURN NEW; END $$`;
      try {
        await prisma.$executeRaw`CREATE TRIGGER "ActionPlan_order_rollback_probe" BEFORE UPDATE ON "ActionPlan" FOR EACH ROW EXECUTE FUNCTION cherry_plan_order_rollback_probe()`;
        assert.equal(
          (
            await call(
              `/projects/${parent.id}/plans/order`,
              "PATCH",
              alice.cookie,
              {
                id: c.id,
                version: c.version,
                targetId: a.id,
                targetVersion: a.version,
                placement: "before",
              },
            )
          ).status,
          500,
        );
        assert.deepEqual(await snapshot(), before);
      } finally {
        await prisma.$executeRaw`DROP TRIGGER IF EXISTS "ActionPlan_order_rollback_probe" ON "ActionPlan"`;
        await prisma.$executeRaw`DROP FUNCTION cherry_plan_order_rollback_probe()`;
      }
    },
  );

  await t.test(
    "plan deletion requires ownership, current version, active parent and no linked tasks",
    async () => {
      const parent = await post("/projects", { title: "Plan deletion" });
      const create = (title) => post(`/projects/${parent.id}/plans`, { title });
      const remove = async (id, query, cookie = alice.cookie) =>
        (await call(`/plans/${id}${query}`, "DELETE", cookie)).status;
      const exists = (id) => prisma.actionPlan.count({ where: { id } });
      const target = await create("Disposable");
      const current = `?version=${target.version}`;

      for (const query of ["", "?version=", "?version=0", "?version=1.5"])
        assert.equal(await remove(target.id, query), 400);
      assert.equal(await remove("not-a-uuid", current), 400);
      assert.equal(await remove(target.id, current, ""), 401);
      assert.equal(await remove(target.id, current, bob.cookie), 404);
      assert.equal(await remove(randomUUID(), current), 404);
      assert.equal(
        await remove(target.id, `?version=${target.version + 1}`),
        409,
      );
      assert.equal(await exists(target.id), 1);

      const linked = await create("With history");
      const task = await prisma.task.create({
        data: {
          ownerId: alice.id,
          actionPlanId: linked.id,
          title: "Linked task",
        },
      });
      const refused = await call(
        `/plans/${linked.id}?version=${linked.version}`,
        "DELETE",
        alice.cookie,
      );
      assert.equal(refused.status, 409);
      assert.equal((await refused.json()).message, "PLAN_HAS_TASKS");
      assert.equal(await exists(linked.id), 1);
      assert.deepEqual(
        await prisma.task.findUniqueOrThrow({ where: { id: task.id } }),
        task,
      );

      const response = await call(
        `/plans/${target.id}${current}`,
        "DELETE",
        alice.cookie,
      );
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { deleted: true });
      assert.equal(await exists(target.id), 0);
      assert.equal(await remove(target.id, current), 404);

      const archived = await create("Archived");
      const sibling = await create("Untouched sibling");
      const siblings = () =>
        prisma.actionPlan.findMany({
          where: { id: { in: [linked.id, sibling.id] } },
          orderBy: { id: "asc" },
        });
      const archive = await patch(archived.id, {
        version: archived.version,
        status: "ARCHIVED",
      });
      assert.equal(archive.status, 200);
      const { version } = await archive.json();
      const before = await siblings();
      assert.equal(await remove(archived.id, `?version=${version}`), 200);
      assert.equal(await exists(archived.id), 0);
      assert.deepEqual(await siblings(), before);

      const frozen = await create("Frozen by project");
      assert.equal(
        (
          await call(`/projects/${parent.id}`, "PATCH", alice.cookie, {
            version: parent.version,
            status: "ARCHIVED",
          })
        ).status,
        200,
      );
      assert.equal(await remove(frozen.id, `?version=${frozen.version}`), 409);
      assert.equal(await exists(frozen.id), 1);
    },
  );

  await t.test(
    "project deletion and plan edits share a lock and leave no orphan",
    async () => {
      const parent = await post("/projects", { title: "Parent deletion race" });
      const plan = await post(`/projects/${parent.id}/plans`, {
        title: "Plan before deletion",
      });
      const results = await Promise.all([
        call(`/projects/${parent.id}`, "DELETE", alice.cookie, {
          version: parent.version,
          confirmation: parent.title,
        }),
        patch(plan.id, { version: plan.version, title: "Concurrent edit" }),
      ]);
      assert.equal(results[0].status, 200);
      assert.ok([200, 404].includes(results[1].status));
      assert.equal(
        await prisma.actionPlan.count({ where: { projectId: parent.id } }),
        0,
      );
      assert.equal(
        (await call(`/plans/${plan.id}`, "GET", alice.cookie)).status,
        404,
      );
    },
  );
});
