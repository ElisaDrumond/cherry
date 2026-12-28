import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { test } from "node:test";
import pg from "pg";

if (process.env.CHERRY_DATABASE_TESTS !== "isolated") {
  throw new Error("Use the isolated test:database runner.");
}
const { Pool } = pg;

test("PostgreSQL enforces ownership, history and temporal invariants", async (t) => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  t.after(() => pool.end());
  const ids = Object.fromEntries(
    [
      "a",
      "b",
      "area",
      "project",
      "plan",
      "task",
      "otherTask",
      "occurrence",
      "otherOccurrence",
      "item",
      "session",
      "connection",
    ].map((name) => [name, randomUUID()]),
  );
  const query = (sql, values = []) => pool.query(sql, values);
  const rejects = (sql, values, code) =>
    assert.rejects(query(sql, values), (error) => error.code === code);
  await query(
    'INSERT INTO "User" (id,email,timezone,locale) VALUES ($1,$3,$4,$5),($2,$3,$4,$5)',
    [ids.a, ids.b, "fixture@example.invalid", "America/Sao_Paulo", "pt-BR"],
  );
  await query('INSERT INTO "Area" (id,"ownerId",name) VALUES ($1,$2,$3)', [
    ids.area,
    ids.a,
    "Fixture area",
  ]);
  await query(
    'INSERT INTO "Project" (id,"ownerId","areaId",title) VALUES ($1,$2,$3,$4)',
    [ids.project, ids.a, ids.area, "Fixture project"],
  );
  await query(
    'INSERT INTO "ActionPlan" (id,"ownerId","projectId",title) VALUES ($1,$2,$3,$4)',
    [ids.plan, ids.a, ids.project, "Fixture plan"],
  );
  await query(
    'INSERT INTO "Task" (id,"ownerId","actionPlanId",title) VALUES ($1,$2,$3,$4)',
    [ids.task, ids.a, ids.plan, "Planned fixture"],
  );
  await query('INSERT INTO "Task" (id,"ownerId",title) VALUES ($1,$2,$3)', [
    ids.otherTask,
    ids.b,
    "Inbox fixture",
  ]);
  await query(
    'INSERT INTO "TaskOccurrence" (id,"ownerId","taskId","recurrenceKey") VALUES ($1,$2,$3,$4),($5,$2,$3,$6)',
    [
      ids.occurrence,
      ids.a,
      ids.task,
      "2027-01-11",
      ids.otherOccurrence,
      "2027-01-12",
    ],
  );
  await query(
    'INSERT INTO "ChecklistItem" (id,"ownerId","taskId",label) VALUES ($1,$2,$3,$4)',
    [ids.item, ids.a, ids.task, "Fixture step"],
  );

  await t.test(
    "project dates require paired precision and canonical month anchors",
    async () => {
      for (const sql of [
        `UPDATE "Project" SET "startDate" = '2027-03-01' WHERE id=$1`,
        `UPDATE "Project" SET "startPrecision" = 'DAY' WHERE id=$1`,
        `UPDATE "Project" SET "startDate" = '2027-03-15', "startPrecision" = 'MONTH' WHERE id=$1`,
        `UPDATE "Project" SET color = 'red' WHERE id=$1`,
      ])
        await rejects(sql, [ids.project], "23514");
      await query(
        `UPDATE "Project" SET "startDate" = '2027-03-01', "startPrecision" = 'MONTH', status = 'PLANNED' WHERE id=$1`,
        [ids.project],
      );
      await query(
        `UPDATE "Project" SET "startDate" = NULL, "startPrecision" = NULL, status = 'ACTIVE' WHERE id=$1`,
        [ids.project],
      );
    },
  );

  await t.test(
    "composite foreign keys reject missing or foreign-owned parents",
    async () => {
      for (const [sql, values] of [
        [
          'INSERT INTO "Project" ("ownerId","areaId",title) VALUES ($1,$2,$3)',
          [ids.b, ids.area, "Invalid"],
        ],
        [
          'INSERT INTO "ActionPlan" ("ownerId","projectId",title) VALUES ($1,$2,$3)',
          [ids.b, ids.project, "Invalid"],
        ],
        [
          'INSERT INTO "Task" ("ownerId","actionPlanId",title) VALUES ($1,$2,$3)',
          [ids.b, ids.plan, "Invalid"],
        ],
        [
          'INSERT INTO "TaskOccurrence" ("ownerId","taskId","recurrenceKey") VALUES ($1,$2,$3)',
          [ids.b, ids.task, "foreign"],
        ],
        [
          'INSERT INTO "Task" ("ownerId",title) VALUES ($1,$2)',
          [randomUUID(), "Missing owner"],
        ],
      ])
        await rejects(sql, values, "23503");
      assert.equal(
        (
          await query('SELECT "actionPlanId" FROM "Task" WHERE id=$1', [
            ids.otherTask,
          ])
        ).rows[0].actionPlanId,
        null,
      );
    },
  );

  await t.test(
    "identity and recurrence keys are unique without email account merging",
    async () => {
      await query(
        'INSERT INTO "AuthIdentity" ("userId",provider,issuer,subject) VALUES ($1,$2,$3,$4)',
        [ids.a, "fixture", "https://issuer.example.invalid", "subject"],
      );
      await rejects(
        'INSERT INTO "AuthIdentity" ("userId",provider,issuer,subject) VALUES ($1,$2,$3,$4)',
        [ids.b, "fixture", "https://issuer.example.invalid", "subject"],
        "23505",
      );
      await rejects(
        'INSERT INTO "TaskOccurrence" ("ownerId","taskId","recurrenceKey") VALUES ($1,$2,$3)',
        [ids.a, ids.task, "2027-01-11"],
        "23505",
      );
      assert.equal(
        (
          await query(
            'SELECT count(*)::int AS count FROM "User" WHERE email=$1',
            ["fixture@example.invalid"],
          )
        ).rows[0].count,
        2,
      );
    },
  );

  await t.test(
    "transitions belong to the occurrence owner, change state and block deletion",
    async () => {
      const insert =
        'INSERT INTO "OccurrenceTransition" ("ownerId","occurrenceId","fromStatus","toStatus") VALUES ($1,$2,$3,$4)';
      await rejects(insert, [ids.b, ids.occurrence, "TODO", "DONE"], "23503");
      await rejects(insert, [ids.a, ids.occurrence, "DONE", "DONE"], "23514");
      await query(insert, [ids.a, ids.occurrence, "TODO", "IN_PROGRESS"]);
      await rejects(
        'DELETE FROM "TaskOccurrence" WHERE id=$1',
        [ids.occurrence],
        "23001",
      );
      await query(
        'DELETE FROM "OccurrenceTransition" WHERE "occurrenceId"=$1',
        [ids.occurrence],
      );
    },
  );

  await t.test(
    "duration, recurrence bounds, fields and completed timestamps are constrained",
    async () => {
      await rejects(
        'UPDATE "Task" SET "estimateMinutes"=0 WHERE id=$1',
        [ids.task],
        "23514",
      );
      await rejects(
        "UPDATE \"TaskOccurrence\" SET status='DONE' WHERE id=$1",
        [ids.occurrence],
        "23514",
      );
      await rejects(
        'INSERT INTO "RecurrenceRule" ("ownerId","taskId",frequency,interval,"startDate",timezone) VALUES ($1,$2,\'DAILY\',0,\'2027-01-11\',\'America/Sao_Paulo\')',
        [ids.a, ids.task],
        "23514",
      );
      await rejects(
        'INSERT INTO "RecurrenceRule" ("ownerId","taskId",frequency,weekdays,"startDate",timezone) VALUES ($1,$2,\'WEEKLY\',ARRAY[8],\'2027-01-11\',\'America/Sao_Paulo\')',
        [ids.a, ids.task],
        "23514",
      );
      for (const [frequency, weekdays, monthDay] of [
        ["WEEKLY", [], null],
        ["WEEKLY", [1], 1],
        ["MONTHLY", [], null],
        ["DAILY", [1], null],
      ])
        await rejects(
          'INSERT INTO "RecurrenceRule" ("ownerId","taskId",frequency,weekdays,"monthDay","startDate",timezone) VALUES ($1,$2,$3,$4,$5,\'2027-01-11\',\'UTC\')',
          [ids.a, ids.task, frequency, weekdays, monthDay],
          "23514",
        );
      await query(
        'INSERT INTO "RecurrenceRule" ("ownerId","taskId",frequency,weekdays,"startDate",timezone) VALUES ($1,$2,\'WEEKLY\',ARRAY[1,3],\'2027-01-11\',\'America/Sao_Paulo\')',
        [ids.a, ids.task],
      );
    },
  );

  const sessionSql =
    'INSERT INTO "Session" (id,"ownerId","occurrenceId","startAt","endAt",timezone) VALUES ($1,$2,$3,$4,$5,\'America/Sao_Paulo\')';
  await t.test(
    "sessions preserve instants and reject overlap while allowing adjacency",
    async () => {
      await query(sessionSql, [
        ids.session,
        ids.a,
        ids.occurrence,
        "2027-01-11T09:00:00-03:00",
        "2027-01-11T10:00:00-03:00",
      ]);
      await rejects(
        sessionSql,
        [
          randomUUID(),
          ids.a,
          ids.occurrence,
          "2027-01-11T09:30:00-03:00",
          "2027-01-11T10:30:00-03:00",
        ],
        "23P01",
      );
      await rejects(
        sessionSql,
        [
          randomUUID(),
          ids.a,
          ids.occurrence,
          "2027-01-11T11:00:00Z",
          "2027-01-11T11:00:00Z",
        ],
        "23514",
      );
      await rejects(
        sessionSql,
        [
          randomUUID(),
          ids.b,
          ids.occurrence,
          "2027-01-11T15:00:00Z",
          "2027-01-11T16:00:00Z",
        ],
        "23503",
      );
      await query(sessionSql, [
        randomUUID(),
        ids.a,
        ids.occurrence,
        "2027-01-11T10:00:00-03:00",
        "2027-01-11T11:00:00-03:00",
      ]);
      assert.equal(
        (
          await query('SELECT "startAt" FROM "Session" WHERE id=$1', [
            ids.session,
          ])
        ).rows[0].startAt.toISOString(),
        "2027-01-11T12:00:00.000Z",
      );
      assert.equal(
        (
          await query('SELECT status FROM "TaskOccurrence" WHERE id=$1', [
            ids.occurrence,
          ])
        ).rows[0].status,
        "TODO",
      );
    },
  );

  await t.test(
    "concurrent overlapping writes admit exactly one session",
    async () => {
      const results = await Promise.allSettled(
        [1, 2].map(() =>
          query(sessionSql, [
            randomUUID(),
            ids.a,
            ids.occurrence,
            "2027-02-01T12:00:00Z",
            "2027-02-01T13:00:00Z",
          ]),
        ),
      );
      assert.equal(
        results.filter((result) => result.status === "fulfilled").length,
        1,
      );
      const failure = results.find((result) => result.status === "rejected");
      assert.equal(failure.reason.code, "23P01");
    },
  );

  await t.test(
    "checklist completion belongs to its occurrence and task",
    async () => {
      await query(
        'INSERT INTO "ChecklistItemState" ("ownerId","taskId","occurrenceId","checklistItemId","isDone") VALUES ($1,$2,$3,$4,true),($1,$2,$5,$4,false)',
        [ids.a, ids.task, ids.occurrence, ids.item, ids.otherOccurrence],
      );
      await rejects(
        'UPDATE "ChecklistItemState" SET "taskId"=$1 WHERE "occurrenceId"=$2',
        [ids.otherTask, ids.occurrence],
        "23503",
      );
      const states = await query(
        'SELECT "isDone" FROM "ChecklistItemState" WHERE "checklistItemId"=$1 ORDER BY "isDone"',
        [ids.item],
      );
      assert.deepEqual(
        states.rows.map((row) => row.isDone),
        [false, true],
      );
    },
  );

  await t.test(
    "calendar mappings enforce owner, calendar and active uniqueness",
    async () => {
      await query(
        'INSERT INTO "GoogleConnection" (id,"ownerId","externalAccountId","calendarId","isActive") VALUES ($1,$2,$3,$4,true)',
        [ids.connection, ids.a, "fixture-account", "fixture-calendar"],
      );
      await rejects(
        'INSERT INTO "GoogleConnection" ("ownerId","externalAccountId","calendarId","isActive") VALUES ($1,$2,$3,true)',
        [ids.a, "other-account", "other-calendar"],
        "23505",
      );
      const mappingSql =
        'INSERT INTO "EventMapping" ("ownerId","connectionId","calendarId","sessionId","externalEventId") VALUES ($1,$2,$3,$4,$5)';
      await query(mappingSql, [
        ids.a,
        ids.connection,
        "fixture-calendar",
        ids.session,
        "fixture-event",
      ]);
      await rejects(
        mappingSql,
        [
          ids.a,
          ids.connection,
          "fixture-calendar",
          ids.session,
          "second-event",
        ],
        "23505",
      );
      await rejects(
        'UPDATE "EventMapping" SET "ownerId"=$1 WHERE "connectionId"=$2',
        [ids.b, ids.connection],
        "23503",
      );
      await rejects(
        'UPDATE "EventMapping" SET "calendarId"=$1 WHERE "connectionId"=$2',
        ["wrong-calendar", ids.connection],
        "23503",
      );
      await query(
        'UPDATE "EventMapping" SET "isActive"=false WHERE "connectionId"=$1',
        [ids.connection],
      );
      await rejects(
        mappingSql,
        [
          ids.a,
          ids.connection,
          "fixture-calendar",
          ids.session,
          "fixture-event",
        ],
        "23505",
      );
      await query(
        'INSERT INTO "SyncCursor" ("ownerId","connectionId","calendarId") VALUES ($1,$2,$3)',
        [ids.a, ids.connection, "fixture-calendar"],
      );
      await rejects(
        'INSERT INTO "SyncCursor" ("ownerId","connectionId","calendarId") VALUES ($1,$2,$3)',
        [ids.a, ids.connection, "fixture-calendar"],
        "23505",
      );
    },
  );

  await t.test(
    "history is restricted and cancelled sessions preserve planning",
    async () => {
      await rejects('DELETE FROM "Task" WHERE id=$1', [ids.task], "23001");
      await rejects(
        'DELETE FROM "TaskOccurrence" WHERE id=$1',
        [ids.occurrence],
        "23001",
      );
      await rejects('DELETE FROM "User" WHERE id=$1', [ids.a], "23001");
      await query("UPDATE \"Session\" SET status='CANCELLED' WHERE id=$1", [
        ids.session,
      ]);
      await query(sessionSql, [
        randomUUID(),
        ids.a,
        ids.occurrence,
        "2027-01-11T09:00:00-03:00",
        "2027-01-11T10:00:00-03:00",
      ]);
      assert.equal(
        (
          await query('SELECT count(*)::int AS count FROM "Task" WHERE id=$1', [
            ids.task,
          ])
        ).rows[0].count,
        1,
      );
    },
  );

  await t.test(
    "civil dates are independent of the database timezone",
    async () => {
      const client = await pool.connect();
      try {
        await client.query("SET TIME ZONE 'Pacific/Honolulu'");
        await client.query(
          'UPDATE "Task" SET "dueDate"=\'2027-01-11\' WHERE id=$1',
          [ids.task],
        );
        assert.equal(
          (
            await client.query(
              'SELECT "dueDate"::text AS date FROM "Task" WHERE id=$1',
              [ids.task],
            )
          ).rows[0].date,
          "2027-01-11",
        );
        await client.query("RESET TIME ZONE");
      } finally {
        client.release();
      }
    },
  );

  await t.test("task and outbox writes roll back atomically", async () => {
    const taskId = randomUUID();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        'INSERT INTO "Task" (id,"ownerId",title) VALUES ($1,$2,$3)',
        [taskId, ids.a, "Transactional fixture"],
      );
      await client.query(
        'INSERT INTO "OutboxEvent" ("ownerId",type,"aggregateId") VALUES ($1,$2,$3)',
        [ids.a, "fixture.created", taskId],
      );
      await client.query("ROLLBACK");
    } finally {
      client.release();
    }
    assert.equal(
      (
        await query('SELECT count(*)::int AS count FROM "Task" WHERE id=$1', [
          taskId,
        ])
      ).rows[0].count,
      0,
    );
    assert.equal(
      (
        await query(
          'SELECT count(*)::int AS count FROM "OutboxEvent" WHERE "aggregateId"=$1',
          [taskId],
        )
      ).rows[0].count,
      0,
    );
  });
});
