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
        email: "nest-fixture@example.invalid",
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
