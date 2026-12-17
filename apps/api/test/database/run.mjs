import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import process from "node:process";

const container = `cherry-database-test-${randomUUID()}`;
let isCreated = false;

function docker(...args) {
  return execFileSync("docker", args, {
    encoding: "utf8",
    timeout: 60000,
  }).trim();
}

try {
  docker(
    "run",
    "--detach",
    "--rm",
    "--name",
    container,
    "--publish",
    "127.0.0.1::5432",
    "--env",
    "POSTGRES_USER=cherry_test",
    "--env",
    "POSTGRES_PASSWORD=cherry_test_only",
    "--env",
    "POSTGRES_DB=cherry_test",
    "--tmpfs",
    "/var/lib/postgresql",
    "postgres:18.7-bookworm",
  );
  isCreated = true;

  let isReady = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    const result = spawnSync(
      "docker",
      [
        "exec",
        container,
        "pg_isready",
        "-h",
        "127.0.0.1",
        "-U",
        "cherry_test",
        "-d",
        "cherry_test",
      ],
      { stdio: "ignore" },
    );
    if (result.status === 0) {
      isReady = true;
      break;
    }
    await setTimeout(500);
  }
  if (!isReady) throw new Error("Isolated PostgreSQL did not become ready.");

  const port = docker("port", container, "5432/tcp").split(":").at(-1);
  if (!port || !/^\d+$/.test(port))
    throw new Error("Invalid isolated database port.");
  const env = {
    ...process.env,
    DATABASE_URL: `postgresql://cherry_test:cherry_test_only@127.0.0.1:${port}/cherry_test`,
    CHERRY_DATABASE_TESTS: "isolated",
  };
  for (const args of [
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    ["node_modules/prisma/build/index.js", "migrate", "status"],
    ["node_modules/prisma/build/index.js", "db", "seed"],
    ["node_modules/prisma/build/index.js", "db", "seed"],
    [
      "node_modules/prisma/build/index.js",
      "migrate",
      "diff",
      "--from-config-datasource",
      "--to-schema",
      "prisma/schema.prisma",
      "--exit-code",
    ],
    ["--test", "test/database/*.test.mjs"],
  ]) {
    const result = spawnSync(process.execPath, args, { env, stdio: "inherit" });
    if (result.status !== 0)
      throw new Error(
        `Database verification failed (${result.status ?? "spawn error"}).`,
      );
  }
} finally {
  if (isCreated) docker("rm", "--force", container);
}
