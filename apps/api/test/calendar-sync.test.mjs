import assert from "node:assert/strict";
import { URL } from "node:url";
import { test } from "node:test";
import {
  CalendarApiError,
  conditionalUpdate,
  deterministicEventId,
  ensureEvent,
  syncEvents,
  syncWithRecovery,
} from "../dist/calendar/calendar-sync.js";

const path = "/calendars/test/events";
const sessionId = "abcdef01-2345-4678-8901-abcdef012345";
const id = deterministicEventId(sessionId);
const event = (eventId, etag = "v1") => ({
  id: eventId,
  status: "confirmed",
  etag,
  extendedProperties: { private: { cherrySessionId: sessionId } },
});

test("full and incremental pagination commit cursor only after final page", async () => {
  const calls = [];
  const initial = await syncEvents(async (url) => {
    const query = new URL(url, "https://test.invalid").searchParams;
    calls.push(query);
    assert.equal(query.get("showDeleted"), "true");
    assert.equal(query.has("syncToken"), false);
    return query.has("pageToken")
      ? { items: [event("second")], nextSyncToken: "full" }
      : { items: [event(id)], nextPageToken: "page-two" };
  }, path);
  assert.equal(calls.length, 2);
  assert.equal(initial.events.size, 2);
  const incremental = await syncEvents(
    async (url) => {
      const query = new URL(url, "https://test.invalid").searchParams;
      assert.equal(query.get("syncToken"), "full");
      return query.has("pageToken")
        ? {
            items: [{ id: "second", status: "cancelled" }],
            nextSyncToken: "delta",
          }
        : { items: [event(id, "v2")], nextPageToken: "delta-two" };
    },
    path,
    initial,
  );
  assert.equal(initial.events.get(id).etag, "v1");
  assert.equal(initial.events.size, 2);
  assert.equal(incremental.events.size, 1);
  assert.equal(incremental.events.get(id).etag, "v2");
  assert.equal(incremental.syncToken, "delta");
});

test("410 rebuilds only the external projection; failed page preserves previous state", async () => {
  const prior = await syncEvents(
    async () => ({ items: [event(id)], nextSyncToken: "old" }),
    path,
  );
  const calls = [];
  const recovered = await syncWithRecovery(
    async (url) => {
      calls.push(url);
      if (url.includes("syncToken=")) throw new CalendarApiError(410);
      return { items: [event("replacement")], nextSyncToken: "new" };
    },
    path,
    prior,
  );
  assert.equal(recovered.recovered, true);
  assert.equal(recovered.snapshot.events.has(id), false);
  assert.equal(recovered.snapshot.syncToken, "new");
  assert.equal(prior.events.has(id), true);
  assert.equal(calls.length, 2);
  await assert.rejects(
    syncEvents(
      async (url) => {
        if (url.includes("pageToken=")) throw new CalendarApiError(503);
        return { items: [event(id, "changed")], nextPageToken: "next" };
      },
      path,
      prior,
    ),
    /CALENDAR_API_FAILED/,
  );
  assert.equal(prior.events.get(id).etag, "v1");
  assert.equal(prior.syncToken, "old");
  await assert.rejects(
    syncWithRecovery(
      async () => {
        throw new CalendarApiError(403);
      },
      path,
      prior,
    ),
  );
  await assert.rejects(
    syncEvents(async () => ({ items: [], nextPageToken: "loop" }), path),
    /REPEATED_PAGE_TOKEN/,
  );
});

test("same event ID reconciles 409 and lost response, rejects foreign identity", async () => {
  let stored;
  let writes = 0;
  const request = async (url, method, body) => {
    if (method === "POST") {
      writes++;
      assert.equal(body.id, id);
      if (stored) throw new CalendarApiError(409);
      stored = { ...body, status: "confirmed", etag: "v1" };
      throw new Error("lost response");
    }
    assert.equal(url, path + "/" + id);
    return stored;
  };
  assert.equal((await ensureEvent(request, path, sessionId, {})).id, id);
  assert.equal((await ensureEvent(request, path, sessionId, {})).id, id);
  assert.equal(writes, 2);
  assert.equal(stored.id, id);
  stored = event(id);
  stored.extendedProperties.private.cherrySessionId = "foreign";
  await assert.rejects(
    ensureEvent(request, path, sessionId, {}),
    /EVENT_IDENTITY_CONFLICT/,
  );
});

test("conditional write detects conflict without blind retry", async () => {
  let calls = 0;
  const result = await conditionalUpdate(
    async (url, method, body, headers) => {
      calls++;
      assert.equal(url, path + "/" + id + "?sendUpdates=none");
      assert.equal(method, "PATCH");
      assert.deepEqual(body, { summary: "local edit" });
      assert.equal(headers["If-Match"], "v1");
      throw new CalendarApiError(412);
    },
    path + "/" + id,
    "v1",
    { summary: "local edit" },
  );
  assert.equal(result, "conflict");
  assert.equal(calls, 1);
});
