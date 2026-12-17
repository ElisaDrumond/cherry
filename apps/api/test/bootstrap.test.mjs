import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { NestFactory } from "@nestjs/core";
import { Module } from "@nestjs/common";
import { HealthController } from "../dist/health.controller.js";
import { parsePort } from "../dist/port.js";

test("port configuration rejects malformed and out-of-range values", () => {
  assert.equal(parsePort(undefined), 3000);
  assert.equal(parsePort("3001"), 3001);
  assert.equal(parsePort("65535"), 65535);
  for (const value of ["", "0", "65536", "-1", "3.5", "3000junk", " 3000"]) {
    assert.throws(() => parsePort(value), /API_PORT/);
  }
});

test("health endpoint responds over HTTP without internal details", async () => {
  class HealthTestModule {}
  Module({ controllers: [HealthController] })(HealthTestModule);
  const app = await NestFactory.create(HealthTestModule, { logger: false });
  app.setGlobalPrefix("api/v1");
  try {
    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();
    const response = await globalThis.fetch(`${url}/api/v1/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ok" });
    assert.equal((await globalThis.fetch(`${url}/health`)).status, 404);
  } finally {
    await app.close();
  }
});
