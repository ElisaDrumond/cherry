import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createArea,
  deleteArea,
  listAreas,
  listActiveAreas,
  moveArea,
  updateArea,
} from "../src/features/planning/areas-api.ts";
import { AuthError } from "../src/shared/api/http.ts";

const area = {
  id: "f0040000-0000-4000-8000-000000000004",
  name: "Estudos",
  color: null,
  position: 0,
  archivedAt: null,
  createdAt: "2026-12-17T10:00:00.000Z",
  updatedAt: "2026-12-17T10:00:00.000Z",
  version: 1,
};

test("area client validates private responses and sends explicit version", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/api/v1/areas?state=active");
    assert.equal(options.credentials, "same-origin");
    assert.equal(options.cache, "no-store");
    return Response.json({ items: [area], nextCursor: null });
  });
  assert.deepEqual(await listAreas("active", null), {
    items: [area],
    nextCursor: null,
  });
  fetch.mock.mockImplementation(async (url, options) => {
    assert.equal(url, `/api/v1/areas/${area.id}`);
    assert.equal(options.method, "PATCH");
    assert.deepEqual(JSON.parse(options.body), { archived: true, version: 1 });
    return Response.json({ ...area, version: 2 });
  });
  assert.equal((await updateArea(area, { archived: true })).version, 2);
  fetch.mock.mockImplementation(
    async () => new Response(null, { status: 409 }),
  );
  await assert.rejects(
    updateArea(area, { name: "Outro" }),
    (error) => error instanceof AuthError && error.status === 409,
  );
  fetch.mock.mockImplementation(async () => Response.json({ items: [null] }));
  await assert.rejects(listAreas("active", null));
  fetch.mock.mockImplementation(async () =>
    Response.json({ ...area, version: 0 }),
  );
  await assert.rejects(createArea({ name: "Estudos", color: null }));
});

test("active areas are loaded across pages and moving sends both versions", async (t) => {
  const second = {
    ...area,
    id: "f0040000-0000-4000-8000-000000000005",
    position: 1,
  };
  const fetch = t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url, "/api/v1/areas?state=active");
    return Response.json({ items: [area], nextCursor: "next" });
  });
  fetch.mock.mockImplementation(async (url) => {
    if (url.endsWith("cursor=next"))
      return Response.json({ items: [second], nextCursor: null });
    return Response.json({ items: [area], nextCursor: "next" });
  });
  assert.deepEqual(await listActiveAreas(), {
    items: [area, second],
    nextCursor: null,
  });
  fetch.mock.mockImplementation(async (url, options) => {
    assert.equal(url, "/api/v1/areas/order");
    assert.equal(options.method, "PATCH");
    assert.deepEqual(JSON.parse(options.body), {
      id: second.id,
      version: second.version,
      targetId: area.id,
      targetVersion: area.version,
      placement: "before",
    });
    return Response.json({ reordered: true });
  });
  await moveArea(second, area, "before");
  fetch.mock.mockImplementation(
    async () => new Response(null, { status: 409 }),
  );
  await assert.rejects(
    moveArea(second, area, "before"),
    (error) => error instanceof AuthError && error.status === 409,
  );
});

test("deleting an area sends its version and requires confirmation", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, `/api/v1/areas/${area.id}`);
    assert.equal(options.method, "DELETE");
    assert.deepEqual(JSON.parse(options.body), { version: area.version });
    return Response.json({ deleted: true });
  });
  await deleteArea(area);
  fetch.mock.mockImplementation(
    async () => new Response(null, { status: 409 }),
  );
  await assert.rejects(
    deleteArea(area),
    (error) => error instanceof AuthError && error.status === 409,
  );
  fetch.mock.mockImplementation(async () => Response.json({ deleted: false }));
  await assert.rejects(deleteArea(area));
});
