import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { URL, URLSearchParams } from "node:url";
import { test } from "node:test";
import {
  calendarScopes,
  createCalendarAuthorization,
  runCalendarPoc,
} from "../dist/calendar/calendar-poc.js";

const config = {
  clientId: "calendar-test-client",
  clientSecret: "test-only-secret",
  redirectUri: "http://127.0.0.1:5173/api/v1/calendar/poc/callback",
};

test("Calendar consent requests only dedicated calendar and availability scopes with PKCE", () => {
  const a = createCalendarAuthorization(config);
  const b = createCalendarAuthorization(config);
  const url = new URL(a.url);
  assert.equal(url.origin, "https://accounts.google.com");
  assert.notEqual(a.state, b.state);
  assert.notEqual(a.verifier, b.verifier);
  assert.equal(url.searchParams.get("state"), a.state);
  assert.equal(url.searchParams.get("scope"), calendarScopes.join(" "));
  assert.equal(url.searchParams.get("access_type"), "offline");
  assert.equal(url.searchParams.get("include_granted_scopes"), "false");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(
    url.searchParams.get("code_challenge"),
    createHash("sha256").update(a.verifier).digest("base64url"),
  );
  assert.equal(url.searchParams.has("client_secret"), false);
  assert.equal(url.searchParams.has("code_verifier"), false);
});

function controlledGoogle({
  denyScopes = false,
  failCleanup = false,
  failFreeBusy = false,
} = {}) {
  const calls = [];
  let event;
  const id = "test@group.calendar.google.com";
  const json = (value) => globalThis.Response.json(value);
  async function fetcher(input, options) {
    const url = new URL(input);
    calls.push({ path: url.pathname, method: options.method });
    if (url.hostname === "oauth2.googleapis.com") {
      const form = new URLSearchParams(options.body);
      assert.equal(form.get("client_secret"), config.clientSecret);
      if (form.get("grant_type") === "authorization_code") {
        assert.equal(form.get("code_verifier"), "verifier");
        return json({
          scope: denyScopes ? calendarScopes[0] : calendarScopes.join(" "),
          access_token: "initial-token",
          refresh_token: "refresh-token",
        });
      }
      assert.equal(form.get("refresh_token"), "refresh-token");
      return json({ access_token: "refreshed-token" });
    }
    assert.equal(url.hostname, "www.googleapis.com");
    assert.equal(options.headers.authorization, "Bearer refreshed-token");
    const path = decodeURIComponent(url.pathname);
    const calendar = "/calendar/v3/calendars/" + id;
    if (path === "/calendar/v3/calendars" && options.method === "POST")
      return json({ id });
    if (path === calendar + "/events" && options.method === "POST") {
      event = JSON.parse(options.body);
      assert.match(event.id, /^c[0-9a-f]{32}$/);
      return json(event);
    }
    if (path.startsWith(calendar + "/events/")) {
      if (options.method === "PUT") {
        event = { ...event, ...JSON.parse(options.body) };
        return json(event);
      }
      if (options.method === "GET") return json(event);
      if (options.method === "DELETE")
        return new globalThis.Response(null, { status: 204 });
    }
    if (path === "/calendar/v3/freeBusy") {
      assert.deepEqual(JSON.parse(options.body).items, [{ id }]);
      return json({
        calendars: {
          [id]: failFreeBusy
            ? { errors: [{ reason: "internalError" }] }
            : {
                busy: [
                  { start: event.start.dateTime, end: event.end.dateTime },
                ],
              },
        },
      });
    }
    if (path === calendar && options.method === "DELETE")
      return new globalThis.Response(null, { status: failCleanup ? 503 : 204 });
    throw new Error("Unexpected provider request");
  }
  return { calls, fetcher };
}

test("POC refreshes credentials and verifies CRUD, freeBusy and cleanup on a dedicated calendar", async () => {
  const google = controlledGoogle();
  assert.equal(
    await runCalendarPoc(
      config,
      "code",
      "verifier",
      google.fetcher,
      undefined,
      false,
    ),
    "passed",
  );
  assert.deepEqual(
    google.calls.map((call) => call.method),
    ["POST", "POST", "POST", "POST", "PUT", "GET", "POST", "DELETE", "DELETE"],
  );
  assert.ok(google.calls.every((call) => !call.path.includes("primary")));
});

test("missing scopes prevent writes, and failed freeBusy still cleans up", async () => {
  const denied = controlledGoogle({ denyScopes: true });
  assert.equal(
    await runCalendarPoc(
      config,
      "code",
      "verifier",
      denied.fetcher,
      undefined,
      false,
    ),
    "failed",
  );
  assert.equal(denied.calls.length, 1);
  const broken = controlledGoogle({ failFreeBusy: true });
  const failures = [];
  assert.equal(
    await runCalendarPoc(
      config,
      "code",
      "verifier",
      broken.fetcher,
      (stage) => failures.push(stage),
      false,
    ),
    "failed",
  );
  assert.deepEqual(failures, ["freebusy"]);
  assert.equal(broken.calls.at(-1).method, "DELETE");
  const cleanup = controlledGoogle({ failCleanup: true });
  assert.equal(
    await runCalendarPoc(
      config,
      "code",
      "verifier",
      cleanup.fetcher,
      undefined,
      false,
    ),
    "cleanup-required",
  );
});
