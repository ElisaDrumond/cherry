import "reflect-metadata";
import assert from "node:assert/strict";
import process from "node:process";
import { URL } from "node:url";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { test } from "node:test";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../../dist/app.module.js";
import { ProjectsService } from "../../dist/planning/projects/projects.service.js";
import { PrismaService } from "../../dist/database/prisma.service.js";

if (process.env.CHERRY_DATABASE_TESTS !== "isolated") {
  throw new Error("Use the isolated test:database runner.");
}

test("connection failure is explicit and does not expose the connection URL", async () => {
  const original = process.env.DATABASE_URL;
  const url = new URL(original);
  url.port = "1";
  process.env.DATABASE_URL = url.toString();
  const prisma = new PrismaService();
  try {
    await assert.rejects(prisma.onModuleInit(), {
      message:
        "Database connection failed. Check configuration and PostgreSQL availability.",
    });
  } finally {
    await prisma.$disconnect();
    process.env.DATABASE_URL = original;
  }
});

test("Nest owns one connected Prisma provider and preserves health semantics", async () => {
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  let isClosed = false;
  try {
    app.setGlobalPrefix("api/v1");
    await app.listen(0, "127.0.0.1");
    const prisma = app.get(PrismaService);
    assert.equal(prisma, app.get(PrismaService));
    const user = await prisma.user.create({
      data: {
        id: randomUUID(),
        email: `${randomUUID()}@example.invalid`,
        timezone: "America/Sao_Paulo",
        locale: "pt-BR",
      },
    });
    const task = await prisma.task.create({
      data: {
        ownerId: user.id,
        title: "Nest persistence fixture",
        dueDate: new Date("2027-01-11T00:00:00Z"),
      },
    });
    assert.equal(
      (
        await prisma.user.findUniqueOrThrow({
          where: { id: user.id },
          include: { tasks: true },
        })
      ).tasks[0].id,
      task.id,
    );
    assert.equal(task.dueDate.toISOString(), "2027-01-11T00:00:00.000Z");
    const response = await globalThis.fetch(
      `${await app.getUrl()}/api/v1/health`,
    );
    assert.deepEqual(await response.json(), { status: "ok" });
    await app.close();
    isClosed = true;
    const pool = await import("pg");
    const probe = new pool.default.Pool({
      connectionString: process.env.DATABASE_URL,
    });
    try {
      const result = await probe.query(
        "SELECT count(*)::int AS count FROM pg_stat_activity WHERE datname=current_database() AND pid <> pg_backend_pid() AND application_name='cherry-api'",
      );
      assert.equal(result.rows[0].count, 0);
    } finally {
      await probe.end();
    }
  } finally {
    if (!isClosed) await app.close();
  }
});

test("failed HTTP startup releases database connections and exits", async (t) => {
  const server = createServer();
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address === "object");

  const result = spawnSync(process.execPath, ["dist/main.js"], {
    env: { ...process.env, API_PORT: String(address.port) },
    encoding: "utf8",
    timeout: 15000,
    killSignal: "SIGKILL",
  });
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /API startup failed/);
});

test("project deletion enforces ownership, version and linked plan confirmation", async () => {
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    await app.init();
    const prisma = app.get(PrismaService);
    const projects = app.get(ProjectsService);
    const owner = await prisma.user.create({
      data: {
        email: `${randomUUID()}@example.invalid`,
        timezone: "America/Sao_Paulo",
        locale: "pt-BR",
      },
    });

    const other = await prisma.user.create({
      data: {
        email: `${randomUUID()}@example.invalid`,
        timezone: "America/Sao_Paulo",
        locale: "pt-BR",
      },
    });
    const project = await prisma.project.create({
      data: { ownerId: owner.id, title: "Delete fixture" },
    });
    const input = { version: project.version, confirmation: "" };
    await assert.rejects(projects.remove(other.id, project.id, input), {
      status: 404,
    });
    await assert.rejects(
      projects.remove(owner.id, project.id, { ...input, version: 999 }),
      { status: 409 },
    );
    const plan = await prisma.actionPlan.create({
      data: { ownerId: owner.id, projectId: project.id, title: "Plan" },
    });
    const task = await prisma.task.create({
      data: { ownerId: owner.id, actionPlanId: plan.id, title: "Task" },
    });
    assert.equal((await projects.get(owner.id, project.id)).linkedPlans, 1);
    await assert.rejects(projects.remove(owner.id, project.id, input), {
      status: 409,
    });
    assert.ok(await prisma.task.findUnique({ where: { id: task.id } }));
    // Force a failure at the final delete, after descendants were removed.
    await prisma.$executeRawUnsafe(
      "CREATE FUNCTION cherry_test_reject_project_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced rollback'; END; $$",
    );
    try {
      await prisma.$executeRawUnsafe(
        'CREATE TRIGGER cherry_test_reject_project_delete BEFORE DELETE ON "Project" FOR EACH ROW EXECUTE FUNCTION cherry_test_reject_project_delete()',
      );
      await assert.rejects(
        projects.remove(owner.id, project.id, {
          ...input,
          confirmation: project.title,
        }),
        /forced rollback/,
      );
      assert.ok(await prisma.project.findUnique({ where: { id: project.id } }));
      assert.ok(await prisma.actionPlan.findUnique({ where: { id: plan.id } }));
      assert.ok(await prisma.task.findUnique({ where: { id: task.id } }));
    } finally {
      await prisma.$executeRawUnsafe(
        'DROP TRIGGER IF EXISTS cherry_test_reject_project_delete ON "Project"',
      );
      await prisma.$executeRawUnsafe(
        "DROP FUNCTION IF EXISTS cherry_test_reject_project_delete()",
      );
    }
    await projects.remove(owner.id, project.id, {
      ...input,
      confirmation: project.title,
    });
    assert.equal(
      await prisma.task.findUnique({ where: { id: task.id } }),
      null,
    );
    assert.equal(
      await prisma.actionPlan.findUnique({ where: { id: plan.id } }),
      null,
    );
    assert.equal(
      await prisma.project.findUnique({ where: { id: project.id } }),
      null,
    );
    const empty = await prisma.project.create({
      data: { ownerId: owner.id, title: "Empty fixture" },
    });
    await projects.remove(owner.id, empty.id, {
      version: empty.version,
      confirmation: "",
    });
    assert.equal(
      await prisma.project.findUnique({ where: { id: empty.id } }),
      null,
    );
  } finally {
    await app.close();
  }
});
