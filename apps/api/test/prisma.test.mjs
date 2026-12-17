import assert from "node:assert/strict";
import process from "node:process";
import { test } from "node:test";
import { PrismaService } from "../dist/database/prisma.service.js";

test("database configuration errors do not disclose connection credentials", () => {
  const original = process.env.DATABASE_URL;
  try {
    delete process.env.DATABASE_URL;
    assert.throws(() => new PrismaService(), {
      message: "DATABASE_URL is required.",
    });
    for (const value of [
      "not-a-url",
      "https://user:private@example.invalid/database",
      "postgresql://host/",
    ]) {
      process.env.DATABASE_URL = value;
      assert.throws(
        () => new PrismaService(),
        (error) => {
          assert.match(error.message, /^DATABASE_URL /);
          assert.equal(error.message.includes(value), false);
          assert.equal(error.message.includes("private"), false);
          return true;
        },
      );
    }
  } finally {
    if (original === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = original;
  }
});
