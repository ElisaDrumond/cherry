import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchHealth } from "../src/shared/api/health.ts";

test("health client accepts only successful, valid API responses", async (t) => {
  const signal = new AbortController().signal;
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/api/v1/health");
    assert.equal(options.signal, signal);
    return Response.json({ status: "ok" });
  });
  await fetchHealth(signal);

  for (const response of [
    new Response(null, { status: 503 }),
    Response.json({ status: "failed" }),
    Response.json(null),
    new Response("invalid JSON"),
  ]) {
    fetch.mock.mockImplementation(async () => response);
    await assert.rejects(fetchHealth(signal));
  }

  fetch.mock.mockImplementation(async () => {
    throw new TypeError("Network unavailable");
  });
  await assert.rejects(fetchHealth(signal), /Network unavailable/);
});
