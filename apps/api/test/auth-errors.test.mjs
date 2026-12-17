import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { Logger, UnauthorizedException } from "@nestjs/common";
import { AuthExceptionFilter } from "../dist/auth/auth.filter.js";

test("authentication errors never log raw provider or database exceptions", (t) => {
  const logs = [];
  t.mock.method(Logger, "error", (...args) => logs.push(args));
  let status;
  let body;
  const response = {
    status(value) {
      status = value;
      return response;
    },
    json(value) {
      body = value;
    },
  };
  const host = { switchToHttp: () => ({ getResponse: () => response }) };
  const filter = new AuthExceptionFilter();
  filter.catch(
    new Error(
      "private-profile token=private-token https://provider.invalid/?code=private-code",
    ),
    host,
  );
  assert.equal(status, 500);
  assert.deepEqual(body, { statusCode: 500, message: "Internal server error" });
  assert.deepEqual(logs, [
    ["Authentication request failed.", "Authentication"],
  ]);
  filter.catch(new UnauthorizedException(), host);
  assert.equal(status, 401);
  assert.equal(logs.length, 1);
});
