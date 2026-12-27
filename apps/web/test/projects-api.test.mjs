import assert from "node:assert/strict";
import { test } from "node:test";
import {
  deleteProject,
  formatProjectDate,
  formatProjectPeriod,
  getProject,
  listAllProjects,
  listProjects,
  updateProject,
} from "../src/features/planning/projects/projects-api.ts";
import { AuthError } from "../src/shared/api/http.ts";

const project = {
  id: "f0040000-0000-4000-8000-000000000005",
  title: "Study",
  areaId: null,
  area: null,
  objective: "Learn",
  description: null,
  color: null,
  effectiveColor: null,
  priority: "HIGH",
  startDate: "2027-03",
  dueDate: "2027-05-21",
  status: "PLANNED",
  createdAt: "2026-12-18T00:00:00.000Z",
  updatedAt: "2026-12-18T00:00:00.000Z",
  version: 1,
};

test("project client preserves dates, uses explicit filters and versioned mutations", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/api/v1/projects?status=PLANNED&area=none");
    assert.equal(options.credentials, "same-origin");
    return Response.json({ items: [project], nextCursor: null });
  });
  assert.deepEqual(await listProjects("PLANNED", "none", null), {
    items: [project],
    nextCursor: null,
  });
  fetch.mock.mockImplementation(async () =>
    Response.json({ ...project, futureSessions: 2, linkedPlans: 0 }),
  );
  assert.equal((await getProject(project.id)).futureSessions, 2);
  fetch.mock.mockImplementation(async (url, options) => {
    assert.equal(url, `/api/v1/projects/${project.id}`);
    assert.deepEqual(JSON.parse(options.body), {
      status: "ARCHIVED",
      expectedFutureSessions: 2,
      version: 1,
    });
    return Response.json({ ...project, status: "ARCHIVED", version: 2 });
  });
  assert.equal(
    (
      await updateProject(project, {
        status: "ARCHIVED",
        expectedFutureSessions: 2,
      })
    ).version,
    2,
  );
  fetch.mock.mockImplementation(
    async () => new Response(null, { status: 409 }),
  );
  await assert.rejects(
    updateProject(project, { title: "Stale" }),
    (error) => error instanceof AuthError && error.status === 409,
  );
  fetch.mock.mockImplementation(async () =>
    Response.json({ ...project, futureSessions: -1 }),
  );
  await assert.rejects(getProject(project.id));
});

test("civil month formatting never exposes its storage anchor", () => {
  assert.equal(formatProjectDate("2027-03"), "março de 2027");
  assert.equal(formatProjectDate("2027-05-21"), "21 de maio de 2027");
  assert.equal(formatProjectDate(null), "Não definido");
});

test("a period is short and says which boundary is missing", () => {
  assert.equal(
    formatProjectPeriod("2026-08", "2027-06"),
    "ago 2026 – jun 2027",
  );
  assert.equal(
    formatProjectPeriod("2026-09-01", "2026-11-28"),
    "1 set 2026 – 28 nov 2026",
  );
  assert.equal(formatProjectPeriod("2027-09", "2027-09"), "set 2027");
  assert.equal(formatProjectPeriod("2027-03", null), "a partir de mar 2027");
  assert.equal(formatProjectPeriod(null, "2027-05-21"), "até 21 mai 2027");
  assert.equal(formatProjectPeriod(null, null), "Sem período previsto");
});

test("project deletion sends version and exact confirmation", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, `/api/v1/projects/${project.id}`);
    assert.equal(options.method, "DELETE");
    assert.deepEqual(JSON.parse(options.body), {
      version: 1,
      confirmation: "",
    });
    return Response.json({ id: project.id });
  });
  await deleteProject(project, "");
  fetch.mock.mockImplementation(async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body), {
      version: 1,
      confirmation: "Study",
    });
    return new Response(null, { status: 409 });
  });
  await assert.rejects(
    deleteProject(project, "Study"),
    (error) => error instanceof AuthError && error.status === 409,
  );
});

test("project detail requires a valid linked plan count", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ ...project, futureSessions: 0, linkedPlans: 2 }),
  );
  assert.equal((await getProject(project.id)).linkedPlans, 2);
  for (const linkedPlans of [undefined, -1, 1.5, "2"]) {
    fetch.mock.mockImplementation(async () =>
      Response.json({ ...project, futureSessions: 0, linkedPlans }),
    );
    await assert.rejects(getProject(project.id));
  }
});

test("reading every project follows the cursor and rejects a repeated one", async (t) => {
  const urls = [];
  const pages = [
    { items: [project], nextCursor: "next" },
    { items: [project, { ...project, id: "second" }], nextCursor: null },
  ];
  const fetch = t.mock.method(globalThis, "fetch", async (url) => {
    urls.push(url);
    return Response.json(pages[urls.length - 1]);
  });
  const items = await listAllProjects("current");
  assert.deepEqual(
    items.map(({ id }) => id),
    [project.id, "second"],
  );
  assert.deepEqual(urls, [
    "/api/v1/projects?status=current&area=all&limit=100",
    "/api/v1/projects?status=current&area=all&limit=100&cursor=next",
  ]);
  fetch.mock.mockImplementation(async () =>
    Response.json({ items: [], nextCursor: "same" }),
  );
  await assert.rejects(listAllProjects("current"), /lista de projetos mudou/);
});
