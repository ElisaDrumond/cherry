import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BadRequestException,
  ConflictException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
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
  assert.deepEqual(logs, [["API request failed.", "API"]]);
  filter.catch(new UnauthorizedException(), host);
  assert.equal(status, 401);
  assert.equal(logs.length, 1);
  filter.catch(new BadRequestException("private-token"), host);
  assert.deepEqual(body, { statusCode: 400, message: "Bad Request" });
  filter.catch(new NotFoundException("GET /private-path?code=secret"), host);
  assert.deepEqual(body, { statusCode: 404, message: "Not Found" });
  filter.catch(new BadRequestException("INVALID_EMAIL"), host);
  assert.deepEqual(body, { statusCode: 400, message: "INVALID_EMAIL" });
  filter.catch(new ConflictException("PLAN_HAS_TASKS"), host);
  assert.deepEqual(body, { statusCode: 409, message: "PLAN_HAS_TASKS" });
  assert.equal(logs.length, 1);
});
