import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { URL } from "node:url";
import process from "node:process";
import console from "node:console";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";

const container = `cherry-database-test-${randomUUID()}`;
let isCreated = false;
const baseline = mkdtempSync(join(tmpdir(), "cherry-auth-upgrade-"));
if (
  !resolve(baseline).startsWith(resolve(tmpdir()) + sep) ||
  !baseline.includes("cherry-auth-upgrade-")
)
  throw new Error("Unsafe temporary cleanup path.");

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
    AUTH_SECRET: randomBytes(32).toString("hex"),
    AUTH_ORIGIN: "http://127.0.0.1:5173",
  };
  // A second database proves a forward upgrade with existing FND-04 rows.
  docker(
    "exec",
    container,
    "psql",
    "-U",
    "cherry_test",
    "-d",
    "cherry_test",
    "-c",
    "CREATE DATABASE cherry_upgrade",
  );
  const upgradeEnv = {
    ...env,
    DATABASE_URL: env.DATABASE_URL.replace(/cherry_test$/, "cherry_upgrade"),
  };
  const oldMigrations = join(baseline, "migrations");
  for (const name of [
    "migration_lock.toml",
    "20261217000100_initial_schema",
    "20261217000200_integrity",
  ]) {
    cpSync(join("prisma/migrations", name), join(oldMigrations, name), {
      recursive: true,
    });
  }
  const config = join(baseline, "prisma.config.mjs");
  writeFileSync(
    config,
    `export default ${JSON.stringify({ schema: resolve("prisma/schema.prisma"), migrations: { path: oldMigrations }, datasource: { url: upgradeEnv.DATABASE_URL } })};`,
  );
  function run(args, environment = env) {
    const result = spawnSync(process.execPath, args, {
      env: environment,
      stdio: "inherit",
    });
    if (result.status !== 0)
      throw new Error(
        `Database verification failed (${result.status ?? "spawn error"}).`,
      );
  }
  run(
    [
      "node_modules/prisma/build/index.js",
      "migrate",
      "deploy",
      "--config",
      config,
    ],
    upgradeEnv,
  );
  // This fixture deliberately targets the historical SQL schema, not the
  // current generated Prisma client (which expects all later columns).
  docker(
    "exec",
    container,
    "psql",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    "cherry_test",
    "-d",
    "cherry_upgrade",
    "-c",
    readFileSync(new URL("./foundation-upgrade.sql", import.meta.url), "utf8"),
  );
  const snapshot = () =>
    docker(
      "exec",
      container,
      "psql",
      "-U",
      "cherry_test",
      "-d",
      "cherry_upgrade",
      "-At",
      "-c",
      `SELECT ${[
        "User",
        "AuthIdentity",
        "Area",
        "Project",
        "ActionPlan",
        "Task",
        "TaskOccurrence",
        "Session",
      ]
        .map((table) => {
          const source =
            table === "AuthIdentity"
              ? '(SELECT id,"userId",provider,issuer,subject,"verifiedEmail","linkedAt","createdAt","updatedAt" FROM "AuthIdentity")'
              : table === "User"
                ? '(SELECT id,email,timezone,locale,"createdAt","updatedAt",version FROM "User")'
                : table === "Area"
                  ? '(SELECT id,"ownerId",name,color,position,"createdAt","updatedAt",version FROM "Area")'
                  : table === "Project"
                    ? '(SELECT id,"ownerId","areaId",title,objective,description,"startDate","dueDate",priority,status,"createdAt","updatedAt",version FROM "Project")'
                    : table === "ActionPlan"
                      ? '(SELECT id,"ownerId","projectId",title,description,"dueDate",position,status,"createdAt","updatedAt",version FROM "ActionPlan")'
                      : `"${table}"`;
          return `(SELECT md5(coalesce(string_agg(row_to_json(t)::text,'' ORDER BY t.id),'')) FROM ${source} t)`;
        })
        .join(" || ")}`,
    );
  const before = snapshot();
  run(["node_modules/prisma/build/index.js", "migrate", "deploy"], upgradeEnv);
  if (snapshot() !== before)
    throw new Error("Authentication upgrade changed existing foundation rows.");
  const historicalUsers = docker(
    "exec",
    container,
    "psql",
    "-U",
    "cherry_test",
    "-d",
    "cherry_upgrade",
    "-At",
    "-c",
    'SELECT count(*) FROM "User" WHERE "firstLoginAt" IS NULL AND "lastLoginAt" IS NULL AND "onboardingCompletedAt" IS NULL',
  );
  if (historicalUsers !== "2")
    throw new Error("Upgrade fabricated historical login or onboarding dates.");
  const historicalAreas = docker(
    "exec",
    container,
    "psql",
    "-U",
    "cherry_test",
    "-d",
    "cherry_upgrade",
    "-At",
    "-c",
    'SELECT count(*) FROM "Area" WHERE "archivedAt" IS NULL',
  );
  if (historicalAreas !== "1")
    throw new Error("Upgrade archived or removed an existing area.");
  const historicalProjects = docker(
    "exec",
    container,
    "psql",
    "-U",
    "cherry_test",
    "-d",
    "cherry_upgrade",
    "-At",
    "-c",
    `SELECT count(*) FROM "Project" WHERE "startDate" = '2027-01-15' AND "startPrecision" = 'DAY' AND "dueDate" IS NULL AND "duePrecision" IS NULL AND "color" IS NULL`,
  );
  if (historicalProjects !== "1")
    throw new Error(
      "Upgrade did not preserve the precision of legacy projects.",
    );
  const historicalPlans = docker(
    "exec",
    container,
    "psql",
    "-U",
    "cherry_test",
    "-d",
    "cherry_upgrade",
    "-At",
    "-c",
    `SELECT count(*) FROM "ActionPlan" WHERE "dueDate" = '2027-02-15' AND "duePrecision" = 'DAY' AND "startDate" IS NULL AND "startPrecision" IS NULL`,
  );
  if (historicalPlans !== "1")
    throw new Error(
      "Upgrade did not preserve the precision of legacy action plans.",
    );
  const fabricatedTransitions = docker(
    "exec",
    container,
    "psql",
    "-U",
    "cherry_test",
    "-d",
    "cherry_upgrade",
    "-At",
    "-c",
    'SELECT count(*) FROM "OccurrenceTransition"',
  );
  if (fabricatedTransitions !== "0")
    throw new Error("Upgrade fabricated occurrence transitions.");
  run(["node_modules/prisma/build/index.js", "migrate", "status"], upgradeEnv);
  console.info(
    "FND-04 upgrade preserved existing user, identity and planning rows.",
  );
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
    ["--test", "--test-concurrency=1", "test/database/*.test.mjs"],
  ]) {
    run(args);
  }
  if (process.env.CHERRY_BROWSER_TESTS === "1") run(["test/browser-smoke.mjs"]);
} finally {
  if (isCreated) docker("rm", "--force", container);
  rmSync(baseline, { recursive: true });
}
