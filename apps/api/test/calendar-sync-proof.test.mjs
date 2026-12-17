import assert from "node:assert/strict";
import { URL } from "node:url";
import { test } from "node:test";
import { CalendarApiError } from "../dist/calendar/calendar-sync.js";
import { runSyncProof } from "../dist/calendar/calendar-sync-proof.js";

test("sync proof exercises real request sequence, stale write and controlled recovery", async () => {
  const events = new Map();
  const deleted = [];
  const stages = [];
  const calls = [];
  const path = "/calendars/test/events";
  let revision = 0;
  const request = async (raw, method = "GET", body, headers) => {
    const url = new URL(raw, "https://test.invalid");
    const id = url.pathname.startsWith(path + "/")
      ? url.pathname.slice(path.length + 1)
      : null;
    calls.push({ method, id, query: url.searchParams });
    if (method === "POST") {
      if (events.has(body.id)) throw new CalendarApiError(409);
      const created = {
        ...body,
        status: "confirmed",
        etag: String(++revision),
      };
      events.set(body.id, created);
      return created;
    }
    if (method === "PATCH") {
      const current = events.get(id);
      if (current.etag !== headers["If-Match"]) throw new CalendarApiError(412);
      const updated = { ...current, ...body, etag: String(++revision) };
      events.set(id, updated);
      return updated;
    }
    if (method === "DELETE") {
      events.delete(id);
      deleted.push({ id, status: "cancelled" });
      return null;
    }
    if (id) return events.get(id);
    const items = [
      ...events.values(),
      ...(url.searchParams.has("syncToken") ? deleted : []),
    ];
    const offset = Number(url.searchParams.get("pageToken") ?? 0);
    return offset + 1 < items.length
      ? {
          items: items.slice(offset, offset + 1),
          nextPageToken: String(offset + 1),
        }
      : { items: items.slice(offset), nextSyncToken: "cursor-" + revision };
  };
  await runSyncProof(request, path, (stage) => stages.push(stage));
  assert.deepEqual(stages, [
    "sync-idempotency",
    "sync-full",
    "sync-external-change",
    "sync-incremental",
    "sync-conflict",
    "sync-recovery",
  ]);
  assert.equal(events.size, 0);
  assert.equal(calls.filter((call) => call.method === "POST").length, 3);
  assert.equal(calls.filter((call) => call.method === "PATCH").length, 2);
  assert.ok(calls.some((call) => call.query.has("syncToken")));
  assert.ok(calls.some((call) => call.query.has("pageToken")));
});
