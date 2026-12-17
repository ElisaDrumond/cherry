import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { NestFactory } from "@nestjs/core";
import { Module } from "@nestjs/common";
import { HealthController } from "../dist/health.controller.js";
import { parsePort } from "../dist/port.js";
import {
  apiNotFound,
  apiSecurityHeaders,
} from "../dist/security/api-security-headers.js";
import { AuthExceptionFilter } from "../dist/auth/auth.filter.js";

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
  app.use(apiSecurityHeaders);
  app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new AuthExceptionFilter());
  try {
    await app.init();
    app.use(apiNotFound);
    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();
    const response = await globalThis.fetch(`${url}/api/v1/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ok" });
    const missing = await globalThis.fetch(`${url}/health?code=private-code`);
    const missingApi = await globalThis.fetch(
      `${url}/api/v1/missing?code=private-code`,
    );
    for (const result of [missing, missingApi]) {
      assert.equal(result.status, 404);
      assert.deepEqual(await result.json(), {
        statusCode: 404,
        message: "Not Found",
      });
    }
    for (const result of [response, missing, missingApi]) {
      assert.equal(result.headers.get("cache-control"), "no-store");
      assert.equal(result.headers.get("referrer-policy"), "no-referrer");
      assert.equal(result.headers.get("x-content-type-options"), "nosniff");
      assert.equal(result.headers.get("x-frame-options"), "DENY");
      assert.equal(result.headers.get("x-powered-by"), null);
      assert.match(
        result.headers.get("content-security-policy"),
        /frame-ancestors 'none'/,
      );
      assert.match(result.headers.get("permissions-policy"), /camera=\(\)/);
    }
  } finally {
    await app.close();
  }
});
