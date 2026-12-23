import "reflect-metadata";
import assert from "node:assert/strict";
import process from "node:process";
import { Buffer } from "node:buffer";
import { URL, URLSearchParams } from "node:url";
import {
  randomBytes,
  randomUUID,
  generateKeyPairSync,
  sign,
} from "node:crypto";
import { test } from "node:test";
import { Test } from "@nestjs/testing";
import { AppModule } from "../../dist/app.module.js";
import {
  AuthService,
  AUTH_CONFIG,
  AUTH_EMAIL_SENDER,
} from "../../dist/auth/auth.service.js";
import { readAuthConfig } from "../../dist/auth/auth.config.js";
import { authKey } from "../../dist/auth/auth.storage.js";

if (process.env.CHERRY_DATABASE_TESTS !== "isolated")
  throw new Error("Use test:database.");

test("authentication HTTP boundary uses real PostgreSQL, sessions and ownership", async (t) => {
  const config = readAuthConfig({
    AUTH_SECRET: randomBytes(32).toString("hex"),
    AUTH_ORIGIN: "http://127.0.0.1:5173",
    GOOGLE_CLIENT_ID: "controlled-client",
    GOOGLE_CLIENT_SECRET: "controlled-test-only",
  });
  const deliveries = [];
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(AUTH_CONFIG)
    .useValue(config)
    .overrideProvider(AUTH_EMAIL_SENDER)
    .useValue(async (email, url) => {
      deliveries.push({
        email,
        token: new URLSearchParams(new URL(url).hash.slice(1)).get("token"),
      });
    })
    .compile();
  const app = module.createNestApplication({ logger: false });
  app.setGlobalPrefix("api/v1");
  await app.listen(0, "127.0.0.1");
  t.after(() => app.close());
  const base = `${await app.getUrl()}/api/v1`;
  const auth = app.get(AuthService);
  const prisma = auth.prisma;
  const nativeFetch = globalThis.fetch;
  const call = (
    path,
    { method = "GET", cookie = "", body, origin = config.origin } = {},
  ) =>
    nativeFetch(`${base}${path}`, {
      method,
      headers: {
        origin,
        cookie,
        "content-type": "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 OPR/114.0",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
  const cookieOf = (response) =>
    response.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
  async function emailToken(email) {
    await prisma.authStore.deleteMany({ where: { ciphertext: null } });
    assert.equal(
      (await call("/auth/email/request", { method: "POST", body: { email } }))
        .status,
      202,
    );
    return deliveries.findLast((delivery) => delivery.email === email)?.token;
  }
  async function login(email) {
    const token = await emailToken(email);
    const response = await call("/auth/email/confirm", {
      method: "POST",
      body: { token },
    });
    assert.equal(response.status, 200, await response.clone().text());
    const cookie = cookieOf(response);
    return {
      cookie,
      user: await (await call("/me", { cookie })).json(),
      response,
      token,
    };
  }
  const alice = await login("http-alice@example.invalid");
  const bob = await login("http-bob@example.invalid");

  await t.test(
    "areas are private, versioned, paginated and reversible",
    async () => {
      const aliceOptions = { cookie: alice.cookie };
      const bobOptions = { cookie: bob.cookie };
      assert.equal((await call("/areas")).status, 401);
      assert.deepEqual(await (await call("/areas", aliceOptions)).json(), {
        items: [],
        nextCursor: null,
      });

      async function create(name) {
        const response = await call("/areas", {
          ...aliceOptions,
          method: "POST",
          body: { name, color: "#a88daf" },
        });
        assert.equal(response.status, 201);
        assert.equal(response.headers.get("cache-control"), "no-store");
        const result = await response.json();
        assert.equal(result.color, "#A88DAF");
        assert.equal(result.version, 1);
        assert.equal(result.archivedAt, null);
        assert.equal("ownerId" in result, false);
        return result;
      }

      const area = await create(" Estudos ");
      const second = await create("Carreira");
      assert.equal(area.name, "Estudos");
      assert.equal(area.position, 0);
      assert.equal(second.position, 1);
      const page = await (await call("/areas?limit=1", aliceOptions)).json();
      assert.deepEqual(
        page.items.map((item) => item.id),
        [area.id],
      );
      assert.ok(page.nextCursor);
      const next = await (
        await call(`/areas?limit=1&cursor=${page.nextCursor}`, aliceOptions)
      ).json();
      assert.deepEqual(
        next.items.map((item) => item.id),
        [second.id],
      );
      assert.equal(next.nextCursor, null);
      assert.equal(
        (
          await call(
            `/areas?state=archived&cursor=${page.nextCursor}`,
            aliceOptions,
          )
        ).status,
        400,
      );
      assert.deepEqual(await (await call("/areas", bobOptions)).json(), {
        items: [],
        nextCursor: null,
      });

      const move = (body, options = aliceOptions) =>
        call("/areas/order", { ...options, method: "PATCH", body });
      const orderInput = {
        id: area.id,
        version: 1,
        targetId: second.id,
        targetVersion: 1,
        placement: "before",
      };
      assert.equal((await move(orderInput, bobOptions)).status, 404);
      assert.equal(
        (await move({ ...orderInput, targetId: area.id })).status,
        400,
      );
      const endpoint = `/areas/${area.id}`;
      const patch = (body, options = aliceOptions) =>
        call(endpoint, { ...options, method: "PATCH", body });
      const remove = (body, options = aliceOptions, id = area.id) =>
        call(`/areas/${id}`, { ...options, method: "DELETE", body });
      assert.equal((await call(endpoint, bobOptions)).status, 404);
      assert.equal(
        (await patch({ version: 1, name: "Other" }, bobOptions)).status,
        404,
      );
      assert.equal(
        (
          await call("/areas", {
            ...aliceOptions,
            method: "POST",
            body: { name: "Forged", ownerId: bob.user.id },
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await call("/areas", {
            ...aliceOptions,
            method: "POST",
            origin: "https://untrusted.invalid",
            body: { name: "CSRF" },
          })
        ).status,
        403,
      );
      assert.equal((await patch({ version: 1, name: "" })).status, 400);
      assert.equal((await patch({ version: 1, archivedAt: null })).status, 400);
      const competing = await Promise.all([
        patch({ version: 1, name: "Nova área" }),
        patch({ version: 1, color: null }),
      ]);
      assert.deepEqual(
        competing.map((response) => response.status).sort(),
        [200, 409],
      );
      const current = await (await call(endpoint, aliceOptions)).json();
      assert.equal(current.version, 2);

      const project = await prisma.project.create({
        data: {
          ownerId: alice.user.id,
          areaId: area.id,
          title: "Preservar projeto",
        },
      });
      const archivedResponse = await patch({ version: 2, archived: true });
      assert.equal(archivedResponse.status, 200);
      const archived = await archivedResponse.json();
      assert.ok(archived.archivedAt);
      assert.equal(archived.version, 3);
      assert.equal((await move({ ...orderInput, version: 3 })).status, 404);
      assert.equal((await remove({ version: 3 })).status, 409);
      assert.deepEqual(
        (await (await call("/areas", aliceOptions)).json()).items.map(
          (item) => item.id,
        ),
        [second.id],
      );
      assert.deepEqual(
        (
          await (await call("/areas?state=archived", aliceOptions)).json()
        ).items.map((item) => item.id),
        [area.id],
      );
      assert.equal(
        (await prisma.project.findUniqueOrThrow({ where: { id: project.id } }))
          .areaId,
        area.id,
      );
      assert.equal((await patch({ version: 2, archived: false })).status, 409);
      const restoredResponse = await patch({ version: 3, archived: false });
      assert.equal(restoredResponse.status, 200);
      const restored = await restoredResponse.json();
      assert.equal(restored.id, area.id);
      assert.equal(restored.archivedAt, null);
      assert.equal(restored.version, 4);
      assert.deepEqual(
        (await (await call("/areas", aliceOptions)).json()).items.map(
          (item) => item.id,
        ),
        [second.id, area.id],
      );
      const reorder = { ...orderInput, version: restored.version };
      assert.equal((await move({ ...reorder, targetVersion: 2 })).status, 409);
      assert.equal((await move(reorder)).status, 200);
      const reordered = await (await call("/areas", aliceOptions)).json();
      assert.deepEqual(
        reordered.items.map((item) => [item.id, item.position]),
        [
          [area.id, 0],
          [second.id, 1],
        ],
      );
      assert.equal(reordered.items[0].version, 5);
      assert.equal((await move(reorder)).status, 409);
      assert.equal((await patch({ version: 5, position: 9 })).status, 400);
      assert.equal((await remove({ version: 5 }, {})).status, 401);
      assert.equal((await remove({ version: 5 }, bobOptions)).status, 404);
      assert.equal((await remove({})).status, 400);
      assert.equal((await remove({ version: 4 })).status, 409);
      assert.equal((await remove({ version: 5 })).status, 409);
      assert.equal(
        (
          await remove(
            { version: reordered.items[1].version },
            { ...aliceOptions, origin: "https://untrusted.invalid" },
            second.id,
          )
        ).status,
        403,
      );
      assert.equal(
        (await prisma.project.findUniqueOrThrow({ where: { id: project.id } }))
          .areaId,
        area.id,
      );
      const deleted = await remove(
        { version: reordered.items[1].version },
        aliceOptions,
        second.id,
      );
      assert.equal(deleted.status, 200);
      assert.deepEqual(await deleted.json(), { deleted: true });
      assert.equal(
        (await call(`/areas/${second.id}`, aliceOptions)).status,
        404,
      );
      const concurrent = await create("Concorrente");
      const [deleteAttempt, editAttempt] = await Promise.all([
        remove({ version: concurrent.version }, aliceOptions, concurrent.id),
        call(`/areas/${concurrent.id}`, {
          ...aliceOptions,
          method: "PATCH",
          body: { version: concurrent.version, name: "Outro nome" },
        }),
      ]);
      assert.ok(
        (deleteAttempt.status === 200 && editAttempt.status === 404) ||
          (deleteAttempt.status === 409 && editAttempt.status === 200),
      );

      const archivedEmpty = await create("Sem vínculos");
      const archivedEmptyResponse = await call(`/areas/${archivedEmpty.id}`, {
        ...aliceOptions,
        method: "PATCH",
        body: { version: archivedEmpty.version, archived: true },
      });
      assert.equal(archivedEmptyResponse.status, 200);
      const archivedEmptyArea = await archivedEmptyResponse.json();
      assert.equal(
        (
          await remove(
            { version: archivedEmptyArea.version },
            aliceOptions,
            archivedEmptyArea.id,
          )
        ).status,
        200,
      );
    },
  );

  await t.test(
    "projects preserve civil dates, ownership, version, areas and scheduled history",
    async () => {
      const owner = { cookie: alice.cookie };
      const futureYear = new Date().getUTCFullYear() + 1;
      const foreign = { cookie: bob.cookie };
      const areaResponse = await call("/areas", {
        ...owner,
        method: "POST",
        body: { name: "Project area", color: "#819783" },
      });
      assert.equal(areaResponse.status, 201);
      const area = await areaResponse.json();
      const create = (body, options = owner) =>
        call("/projects", { ...options, method: "POST", body });

      assert.equal((await call("/projects")).status, 401);
      for (const past of ["2000-01-01", "2000-01"]) {
        assert.equal(
          (await create({ title: "Past project", startDate: past })).status,
          400,
        );
      }
      assert.equal(
        (await create({ title: "Forged", ownerId: bob.user.id })).status,
        400,
      );
      assert.equal(
        (await create({ title: "Foreign", areaId: area.id }, foreign)).status,
        404,
      );
      assert.equal(
        (await call(`/projects?area=${area.id}`, foreign)).status,
        404,
      );
      assert.equal((await call("/projects/invalid", owner)).status, 404);
      assert.equal(
        (
          await create({
            title: "Invalid",
            startDate: `${futureYear}-04`,
            dueDate: `${futureYear}-03`,
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await create(
            { title: "Wrong origin" },
            { ...owner, origin: "https://untrusted.invalid" },
          )
        ).status,
        403,
      );
      const created = await create({
        title: " Study project ",
        areaId: area.id,
        objective: "Practice",
        startDate: `${futureYear}-03-20`,
        dueDate: `${futureYear}-03`,
        priority: "HIGH",
        status: "PLANNED",
      });
      assert.equal(created.status, 201, await created.clone().text());
      const project = await created.json();
      const endpoint = `/projects/${project.id}`;
      const patch = (body, options = owner) =>
        call(endpoint, { ...options, method: "PATCH", body });
      assert.equal(project.title, "Study project");
      assert.equal(project.startDate, `${futureYear}-03-20`);
      assert.equal(project.dueDate, `${futureYear}-03`);
      assert.equal(project.color, null);
      assert.equal(project.effectiveColor, "#819783");
      assert.equal(project.status, "PLANNED");
      assert.equal("ownerId" in project, false);
      assert.equal((await call(endpoint, foreign)).status, 404);
      assert.equal(
        (await patch({ version: 1, title: "Foreign" }, foreign)).status,
        404,
      );
      assert.equal(
        (await patch({ version: 1, dueDate: `${futureYear}-02` })).status,
        400,
      );
      assert.equal((await patch({ version: 0, title: "Invalid" })).status, 400);
      assert.equal(
        (await patch({ version: 1, startDate: "2000-01-01" })).status,
        400,
      );
      assert.equal(
        (await call(`/projects?area=${area.id}&status=PLANNED`, owner)).status,
        200,
      );
      const page = await (
        await call(`/projects?area=${area.id}&status=PLANNED`, owner)
      ).json();
      assert.deepEqual(
        page.items.map((item) => item.id),
        [project.id],
      );
      const archivedArea = await call(`/areas/${area.id}`, {
        ...owner,
        method: "PATCH",
        body: { version: area.version, archived: true },
      });
      assert.equal(archivedArea.status, 200);
      assert.equal(
        (await create({ title: "New", areaId: area.id })).status,
        409,
      );
      const changed = await patch({
        version: 1,
        areaId: area.id,
        status: "ACTIVE",
      });
      assert.equal(changed.status, 200);
      assert.equal((await patch({ version: 1, title: "Stale" })).status, 409);

      const plan = await prisma.actionPlan.create({
        data: { ownerId: alice.user.id, projectId: project.id, title: "Plan" },
      });
      const task = await prisma.task.create({
        data: { ownerId: alice.user.id, actionPlanId: plan.id, title: "Task" },
      });
      const occurrence = await prisma.taskOccurrence.create({
        data: {
          ownerId: alice.user.id,
          taskId: task.id,
          recurrenceKey: "single",
        },
      });
      const start = new Date(Date.now() + 86400000);
      const session = await prisma.session.create({
        data: {
          ownerId: alice.user.id,
          occurrenceId: occurrence.id,
          startAt: start,
          endAt: new Date(start.getTime() + 1800000),
          timezone: "America/Sao_Paulo",
        },
      });
      const detail = await (await call(endpoint, owner)).json();
      assert.equal(detail.futureSessions, 1);
      assert.equal(
        (await patch({ version: 2, status: "ARCHIVED" })).status,
        409,
      );
      assert.equal(
        (
          await patch({
            version: 2,
            status: "ARCHIVED",
            expectedFutureSessions: 0,
          })
        ).status,
        409,
      );
      const archived = await patch({
        version: 2,
        status: "ARCHIVED",
        expectedFutureSessions: 1,
      });
      assert.equal(archived.status, 200, await archived.clone().text());
      assert.equal((await archived.json()).status, "ARCHIVED");
      assert.equal(
        (await prisma.session.findUnique({ where: { id: session.id } })).status,
        "SCHEDULED",
      );
      const current = await (
        await call(`/projects?area=${area.id}`, owner)
      ).json();
      assert.equal(current.items.length, 0);
      const restored = await patch({
        version: 3,
        status: "PAUSED",
        areaId: null,
      });
      assert.equal(restored.status, 200);
      const result = await restored.json();
      assert.equal(result.status, "PAUSED");
      assert.equal(result.areaId, null);
      const noArea = await (
        await call("/projects?area=none&status=PAUSED", owner)
      ).json();
      assert.ok(noArea.items.some((item) => item.id === project.id));
      assert.equal((await patch({ version: 4, areaId: area.id })).status, 409);
      const first = await (
        await call("/projects?status=all&limit=1", owner)
      ).json();
      assert.equal(first.items.length, 1);
      assert.ok(first.nextCursor);
      const next = await (
        await call(
          `/projects?status=all&limit=1&cursor=${first.nextCursor}`,
          owner,
        )
      ).json();
      assert.equal(next.items.length, 1);
      assert.notEqual(first.items[0].id, next.items[0].id);
      await prisma.project.update({
        where: { id: project.id },
        data: {
          startDate: new Date("2000-01-01T00:00:00Z"),
          startPrecision: "DAY",
        },
      });
      const historical = await patch({
        version: 4,
        title: "Historical project",
        startDate: "2000-01-01",
      });
      assert.equal(historical.status, 200);
      assert.equal((await historical.json()).startDate, "2000-01-01");
      assert.equal(
        (await patch({ version: 5, startDate: "2000-01" })).status,
        400,
      );
      const raceArea = await (
        await call("/areas", {
          ...owner,
          method: "POST",
          body: { name: "Concurrent assignment" },
        })
      ).json();
      const [areaArchive, assignment] = await Promise.all([
        call(`/areas/${raceArea.id}`, {
          ...owner,
          method: "PATCH",
          body: { version: raceArea.version, archived: true },
        }),
        create({ title: "Concurrent project", areaId: raceArea.id }),
      ]);
      assert.equal(areaArchive.status, 200);
      assert.ok([201, 409].includes(assignment.status));
      assert.equal(
        (await create({ title: "After archive", areaId: raceArea.id })).status,
        409,
      );
      if (assignment.status === 201) {
        const linked = await assignment.json();
        assert.equal(
          (await (await call(`/projects/${linked.id}`, owner)).json()).areaId,
          raceArea.id,
        );
      }
    },
  );

  await t.test(
    "Calendar POC requires a separate client and binds state to the initiating session",
    async () => {
      const names = [
        "CALENDAR_POC_ENABLED",
        "CALENDAR_POC_CLIENT_ID",
        "CALENDAR_POC_CLIENT_SECRET",
      ];
      const previous = names.map((name) => process.env[name]);
      try {
        process.env.CALENDAR_POC_ENABLED = "true";
        process.env.CALENDAR_POC_CLIENT_ID = config.googleClientId;
        process.env.CALENDAR_POC_CLIENT_SECRET = "controlled-calendar-secret";
        assert.deepEqual(
          await (await call("/calendar/poc", { cookie: alice.cookie })).json(),
          {
            enabled: false,
            result: null,
          },
        );
        process.env.CALENDAR_POC_CLIENT_ID = "separate-calendar-client";
        assert.equal((await call("/calendar/poc")).status, 401);
        assert.equal(
          (
            await call("/calendar/poc/start", {
              method: "POST",
              cookie: alice.cookie,
              origin: "https://untrusted.invalid",
            })
          ).status,
          403,
        );
        const start = await call("/calendar/poc/start", {
          method: "POST",
          cookie: alice.cookie,
        });
        assert.equal(start.status, 200);
        const state = new URL((await start.json()).url).searchParams.get(
          "state",
        );
        const callback = `/calendar/poc/callback?state=${state}&error=access_denied`;
        assert.equal(
          (await call(callback, { cookie: bob.cookie })).status,
          401,
        );
        assert.equal(
          (await call(callback, { cookie: alice.cookie })).status,
          302,
        );
        assert.equal(
          (await call(callback, { cookie: alice.cookie })).status,
          401,
        );
        assert.deepEqual(
          await (await call("/calendar/poc", { cookie: alice.cookie })).json(),
          {
            enabled: true,
            result: "denied",
          },
        );
        assert.deepEqual(
          await (await call("/calendar/poc", { cookie: bob.cookie })).json(),
          {
            enabled: true,
            result: null,
          },
        );
        assert.equal((await call("/me", { cookie: alice.cookie })).status, 200);
      } finally {
        names.forEach((name, index) => {
          if (previous[index] === undefined) delete process.env[name];
          else process.env[name] = previous[index];
        });
      }
    },
  );

  await t.test(
    "T-24: POST confirmation, expiry, replay, concurrent use and prefetch",
    async () => {
      assert.match(alice.response.headers.get("set-cookie"), /HttpOnly/i);
      assert.match(alice.response.headers.get("set-cookie"), /SameSite=Lax/i);
      assert.deepEqual(await alice.response.json(), { authenticated: true });
      assert.equal(typeof alice.user.createdAt, "string");
      assert.equal(typeof alice.user.firstLoginAt, "string");
      assert.equal(alice.user.firstLoginAt, alice.user.lastLoginAt);
      assert.equal(alice.user.onboardingCompletedAt, null);
      assert.equal(
        (
          await call("/auth/email/confirm", {
            method: "POST",
            body: { token: alice.token },
          })
        ).status,
        401,
      );
      const token = await emailToken("prefetch@example.invalid");
      assert.equal(
        (await call(`/auth/email/confirm?token=${token}`)).status,
        404,
      );
      assert.equal(
        (await call(`/auth/engine/magic-link/verify?token=${token}`)).status,
        404,
      );
      const attempts = await Promise.all(
        [1, 2].map(() =>
          call("/auth/email/confirm", { method: "POST", body: { token } }),
        ),
      );
      assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 401]);
      const expired = await emailToken("expired@example.invalid");
      // Expire this verification record in the authoritative storage, not the test clock.
      await prisma.authStore.updateMany({
        where: { ownerId: null, ciphertext: { not: null } },
        data: { expiresAt: new Date(0) },
      });
      assert.equal(
        (
          await call("/auth/email/confirm", {
            method: "POST",
            body: { token: expired },
          })
        ).status,
        401,
      );
      assert.equal(
        await prisma.authPrincipal.count({
          where: { email: "expired@example.invalid" },
        }),
        0,
      );
    },
  );

  await t.test(
    "successful email login resets only its address limit",
    async () => {
      const email = "reset-limit@example.invalid";
      const token = await emailToken(email);
      const accountKey = authKey(`mail-account:${email}`, config.secret);
      const originBefore = await prisma.authStore.findMany({
        where: { ciphertext: null, keyHash: { not: accountKey } },
        orderBy: { keyHash: "asc" },
      });
      assert.ok(originBefore.length > 0);
      assert.ok(
        await prisma.authStore.findUnique({ where: { keyHash: accountKey } }),
      );
      assert.equal(
        (
          await call("/auth/email/confirm", {
            method: "POST",
            body: { token },
          })
        ).status,
        200,
      );
      assert.equal(
        await prisma.authStore.findUnique({ where: { keyHash: accountKey } }),
        null,
      );
      assert.deepEqual(
        await prisma.authStore.findMany({
          where: { ciphertext: null, keyHash: { not: accountKey } },
          orderBy: { keyHash: "asc" },
        }),
        originBefore,
      );
    },
  );

  await t.test(
    "ownership, default protection, CSRF, fixation and logout",
    async () => {
      assert.equal((await call("/me")).status, 401);
      assert.equal(
        (await call("/me", { cookie: "better-auth.session_token=forged" }))
          .status,
        401,
      );
      const project = await prisma.project.create({
        data: {
          ownerId: alice.user.id,
          title: "Private authentication fixture",
          status: "ACTIVE",
        },
      });
      assert.equal(
        (await call(`/projects/${project.id}`, { cookie: alice.cookie }))
          .status,
        200,
      );
      assert.equal(
        (
          await call(`/projects/${project.id}?ownerId=${alice.user.id}`, {
            cookie: bob.cookie,
          })
        ).status,
        404,
      );
      assert.equal(
        (await call(`/projects/${randomUUID()}`, { cookie: bob.cookie }))
          .status,
        404,
      );
      assert.equal(
        (
          await call("/auth/logout", {
            method: "POST",
            cookie: alice.cookie,
            origin: "https://attacker.invalid",
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await call("/auth/email/request", {
            method: "POST",
            origin: "",
            body: { email: "csrf@example.invalid" },
          })
        ).status,
        403,
      );
      const next = await login("http-alice@example.invalid");
      assert.notEqual(next.cookie, alice.cookie);
      assert.equal(next.user.firstLoginAt, alice.user.firstLoginAt);
      assert.ok(
        Date.parse(next.user.lastLoginAt) >= Date.parse(alice.user.lastLoginAt),
      );
      const polled = await (await call("/me", { cookie: next.cookie })).json();
      assert.equal(polled.lastLoginAt, next.user.lastLoginAt);
      assert.equal(polled.onboardingCompletedAt, null);
      assert.equal(
        (await call("/auth/logout", { method: "POST", cookie: next.cookie }))
          .status,
        200,
      );
      assert.equal((await call("/me", { cookie: next.cookie })).status, 401);
    },
  );

  await t.test(
    "T-28: revocation, expiry, recent authentication and last method",
    async () => {
      const methods = await (
        await call("/auth/methods", { cookie: bob.cookie })
      ).json();
      assert.equal(
        (
          await call(`/auth/methods/${methods[0].id}`, {
            method: "DELETE",
            cookie: bob.cookie,
          })
        ).status,
        403,
      );
      const sessions = await (
        await call("/auth/sessions", { cookie: bob.cookie })
      ).json();
      assert.ok(sessions[0].isCurrent);
      assert.equal(sessions[0].browser, "Opera");
      assert.equal(sessions[0].operatingSystem, "Windows");
      assert.equal(sessions[0].device, "desktop");
      assert.equal(sessions[0].location, null);
      assert.equal(sessions[0].localEnvironment, true);
      assert.equal(typeof sessions[0].createdAt, "string");
      for (const privateField of [
        "ciphertext",
        "token",
        "userAgent",
        "ipAddress",
      ])
        assert.equal(privateField in sessions[0], false);
      assert.equal(
        (
          await call(`/auth/sessions/${sessions[0].id}`, {
            method: "DELETE",
            cookie: alice.cookie,
          })
        ).status,
        200,
      );
      assert.equal((await call("/me", { cookie: bob.cookie })).status, 200);
      assert.equal(
        (
          await call(`/auth/sessions/${sessions[0].id}`, {
            method: "DELETE",
            cookie: bob.cookie,
          })
        ).status,
        200,
      );
      assert.equal((await call("/me", { cookie: bob.cookie })).status, 401);
      const row = await prisma.authStore.findFirstOrThrow({
        where: { ownerId: alice.user.id },
      });
      await prisma.authStore.update({
        where: { keyHash: row.keyHash },
        data: { expiresAt: new Date(0) },
      });
      assert.equal((await call("/me", { cookie: alice.cookie })).status, 401);
    },
  );

  // Only Google's HTTP boundary is mocked: the engine verifies a genuinely signed RSA JWT.
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const jwk = {
    ...publicKey.export({ format: "jwk" }),
    kid: "controlled-rsa",
    alg: "RS256",
    use: "sig",
  };
  let claims = {};
  let invalidSignature = false;
  let tokenRequests = 0;
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = String(input instanceof globalThis.Request ? input.url : input);
    if (url === "https://www.googleapis.com/oauth2/v3/certs")
      return globalThis.Response.json({ keys: [jwk] });
    if (url === "https://oauth2.googleapis.com/token") {
      tokenRequests++;
      const params = new URLSearchParams(options.body);
      assert.ok(params.get("code_verifier"));
      assert.equal(
        params.get("redirect_uri"),
        `${config.origin}/api/v1/auth/engine/callback/google`,
      );
      const now = Math.floor(Date.now() / 1000);
      const header = Buffer.from(
        JSON.stringify({ alg: "RS256", kid: jwk.kid }),
      ).toString("base64url");
      const payload = Buffer.from(
        JSON.stringify({
          iss: "https://accounts.google.com",
          aud: config.googleClientId,
          iat: now,
          exp: now + 3600,
          sub: "google-controlled",
          email: "google@example.invalid",
          email_verified: true,
          name: "Google fixture",
          ...claims,
        }),
      ).toString("base64url");
      const content = `${header}.${payload}`;
      const signature = invalidSignature
        ? randomBytes(256)
        : sign("RSA-SHA256", Buffer.from(content), privateKey);
      return globalThis.Response.json({
        access_token: "never-persist-google-access",
        refresh_token: "never-persist-google-refresh",
        token_type: "Bearer",
        expires_in: 3600,
        id_token: `${content}.${signature.toString("base64url")}`,
      });
    }
    throw new Error(`Unexpected external request: ${new URL(url).origin}`);
  });
  async function google({
    cookie = "",
    link = false,
    overrides = {},
    badSignature = false,
  } = {}) {
    claims = overrides;
    invalidSignature = badSignature;
    const start = await call(link ? "/auth/link/google" : "/auth/google", {
      method: "POST",
      cookie,
    });
    assert.equal(start.status, 200, await start.clone().text());
    const url = new URL((await start.json()).url);
    assert.deepEqual(url.searchParams.get("scope").split(" ").sort(), [
      "email",
      "openid",
      "profile",
    ]);
    assert.equal(url.searchParams.get("code_challenge_method"), "S256");
    const state = url.searchParams.get("state");
    const callback = `/auth/engine/callback/google?code=controlled-code&state=${encodeURIComponent(state)}`;
    const result = await call(callback, {
      cookie: `${cookie}; ${cookieOf(start)}`,
    });
    return {
      result,
      callback,
      stateCookie: cookieOf(start),
      cookie: cookieOf(result),
    };
  }

  await t.test(
    "T-22/T-23/T-27: Google signature, claims, PKCE, scopes, replay and Calendar separation",
    async () => {
      const before = await prisma.authPrincipal.count();
      const sessionCount = await prisma.authStore.count({
        where: { ownerId: { not: null } },
      });
      for (const overrides of [
        { iss: "https://evil.invalid" },
        { aud: "another-client" },
        { exp: 1 },
        { iat: 1 },
      ]) {
        const { result } = await google({ overrides });
        assert.match(result.headers.get("location"), /authError=failed/);
        assert.equal(await prisma.authPrincipal.count(), before);
        assert.equal(
          await prisma.authStore.count({ where: { ownerId: { not: null } } }),
          sessionCount,
        );
      }
      assert.match(
        (await google({ badSignature: true })).result.headers.get("location"),
        /authError=failed/,
      );
      const good = await google();
      assert.equal(good.result.headers.get("location"), config.origin);
      const me = await (await call("/me", { cookie: good.cookie })).json();
      assert.equal(typeof me.firstLoginAt, "string");
      assert.equal(typeof me.lastLoginAt, "string");
      assert.equal(me.onboardingCompletedAt, null);
      assert.equal(me.email, "google@example.invalid");
      assert.equal(
        await prisma.authIdentity.count({
          where: {
            userId: me.id,
            issuer: "https://accounts.google.com",
            subject: "google-controlled",
            accessToken: null,
            refreshToken: null,
            idToken: null,
          },
        }),
        1,
      );
      assert.equal(
        await prisma.googleConnection.count({ where: { ownerId: me.id } }),
        0,
      );
      const count = tokenRequests;
      assert.match(
        (await call(good.callback, { cookie: good.stateCookie })).headers.get(
          "location",
        ),
        /authError=failed/,
      );
      assert.equal(tokenRequests, count);
      assert.match(
        (
          await call("/auth/engine/callback/google?state=forged&code=bad")
        ).headers.get("location"),
        /authError=failed/,
      );
      assert.equal(
        (
          await call("/auth/engine/sign-in/social", {
            method: "POST",
            body: { provider: "google", callbackURL: "https://evil.invalid" },
          })
        ).status,
        404,
      );
    },
  );

  await t.test(
    "T-26: explicit proof, same email rejection, foreign identity and concurrent unlink",
    async () => {
      const user = await login("link-owner@example.invalid");
      const implicit = await google({
        overrides: { sub: "new-google-sub", email: user.user.email },
      });
      assert.match(implicit.result.headers.get("location"), /authError=failed/);
      assert.equal(
        await prisma.authIdentity.count({ where: { userId: user.user.id } }),
        1,
      );
      const linked = await google({
        cookie: user.cookie,
        link: true,
        overrides: { sub: "new-google-sub", email: user.user.email },
      });
      assert.equal(linked.result.headers.get("location"), config.origin);
      const methods = await prisma.authIdentity.findMany({
        where: { userId: user.user.id },
      });
      assert.equal(methods.length, 2);
      const foreign = await login("foreign-owner@example.invalid");
      const stolen = await google({
        cookie: foreign.cookie,
        link: true,
        overrides: { sub: "new-google-sub", email: user.user.email },
      });
      assert.match(stolen.result.headers.get("location"), /authError=failed/);
      assert.equal(
        await prisma.authIdentity.count({ where: { userId: foreign.user.id } }),
        1,
      );
      await assert.rejects(
        prisma.authIdentity.update({
          where: { id: methods[0].id },
          data: { userId: foreign.user.id },
        }),
      );
      const removals = await Promise.all(
        methods.map((method) =>
          call(`/auth/methods/${method.id}`, {
            method: "DELETE",
            cookie: user.cookie,
          }),
        ),
      );
      assert.deepEqual(removals.map((r) => r.status).sort(), [200, 403]);
      assert.equal(
        await prisma.authIdentity.count({ where: { userId: user.user.id } }),
        1,
      );
      const current = await auth.session(
        new globalThis.Headers({ cookie: user.cookie }),
      );
      const key = current.session.token;
      const stored = await auth.storage.get(key);
      const value = JSON.parse(stored);
      value.session.createdAt = new Date(Date.now() - 301000).toISOString();
      await auth.storage.set(key, JSON.stringify(value), 3600);
      assert.equal(
        (
          await call("/auth/link/google", {
            method: "POST",
            cookie: user.cookie,
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await call(`/auth/sessions/${current.session.id}`, {
            method: "DELETE",
            cookie: user.cookie,
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await prisma.authStore.findUniqueOrThrow({
            where: { keyHash: authKey(key, config.secret) },
          })
        ).ciphertext.includes(key),
        false,
      );
    },
  );

  await t.test("T-25: generic responses and atomic abuse limits", async () => {
    // Isolate the rate-limit window from prior scenarios, retaining all sessions.
    await prisma.authStore.deleteMany({ where: { ciphertext: null } });
    const existing = await call("/auth/email/request", {
      method: "POST",
      body: { email: "http-alice@example.invalid" },
    });
    const unknown = await call("/auth/email/request", {
      method: "POST",
      body: { email: "unknown-account@example.invalid" },
    });
    assert.equal(existing.status, unknown.status);
    assert.deepEqual(await existing.json(), await unknown.json());
    const before = deliveries.length;
    await Promise.all(
      Array.from({ length: 8 }, () =>
        call("/auth/email/request", {
          method: "POST",
          body: { email: "limited@example.invalid" },
        }),
      ),
    );
    assert.equal(deliveries.length - before, 3);
    const after = deliveries.length;
    assert.equal(
      (
        await call("/auth/email/request", {
          method: "POST",
          body: { email: "origin-limited@example.invalid" },
        })
      ).status,
      202,
    );
    assert.equal(deliveries.length, after);
    const confirmations = await Promise.all(
      deliveries.slice(before, after).map(({ token }) =>
        call("/auth/email/confirm", {
          method: "POST",
          body: { token },
        }),
      ),
    );
    assert.deepEqual(
      confirmations.map((result) => result.status).sort(),
      [200, 401, 401],
    );
  });

  await t.test(
    "email linking requires recent authentication, matching ownership and fresh proof",
    async () => {
      const googleUser = await google();
      const cookie = googleUser.cookie;
      const before = deliveries.length;
      await prisma.authStore.deleteMany({ where: { ciphertext: null } });
      assert.equal(
        (
          await call("/auth/email/request", {
            method: "POST",
            body: { email: "google@example.invalid" },
          })
        ).status,
        202,
      );
      assert.equal(deliveries.length, before);
      assert.equal(
        (await call("/auth/link/email", { method: "POST", cookie })).status,
        202,
      );
      const token = deliveries.at(-1).token;
      assert.equal(
        (await call("/auth/email/confirm", { method: "POST", body: { token } }))
          .status,
        401,
      );
      assert.equal(
        (await call("/auth/link/email", { method: "POST", cookie })).status,
        202,
      );
      const proof = deliveries.at(-1).token;
      assert.notEqual(token, proof);
      assert.equal(
        (
          await call("/auth/email/confirm", {
            method: "POST",
            cookie,
            body: { token, link: true },
          })
        ).status,
        401,
      );
      const owner = await (await call("/me", { cookie })).json();
      assert.equal(
        await prisma.authIdentity.count({ where: { userId: owner.id } }),
        1,
      );
      assert.equal(
        (
          await call("/auth/email/confirm", {
            method: "POST",
            cookie,
            body: { token: proof, link: true },
          })
        ).status,
        200,
      );
      assert.equal(
        await prisma.authIdentity.count({ where: { userId: owner.id } }),
        2,
      );
      const another = await login("mismatched-link@example.invalid");
      const foreignToken = await emailToken("http-alice@example.invalid");
      assert.equal(
        (
          await call("/auth/email/confirm", {
            method: "POST",
            cookie: another.cookie,
            body: { token: foreignToken, link: true },
          })
        ).status,
        401,
      );
    },
  );

  await t.test(
    "concurrent first login cannot create duplicate principals or identities",
    async () => {
      const email = "concurrent-account@example.invalid";
      const first = await emailToken(email);
      const second = await emailToken(email);
      assert.notEqual(first, second);
      const attempts = await Promise.all(
        [first, second].map((token) =>
          call("/auth/email/confirm", { method: "POST", body: { token } }),
        ),
      );
      assert.deepEqual(
        attempts.map((result) => result.status),
        [401, 200],
      );
      const principal = await prisma.authPrincipal.findUniqueOrThrow({
        where: { email },
      });
      assert.equal(await prisma.user.count({ where: { email } }), 1);
      assert.equal(
        await prisma.authIdentity.count({ where: { userId: principal.id } }),
        1,
      );
    },
  );
});
