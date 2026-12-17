import assert from "node:assert/strict";
import { test } from "node:test";
import { describeSessionDevice } from "../dist/auth/session-device.js";

test("session device labels are conservative and omit raw user agents", () => {
  assert.deepEqual(
    describeSessionDevice(
      "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 OPR/114.0",
    ),
    { browser: "Opera", operatingSystem: "Windows", device: "desktop" },
  );
  assert.deepEqual(
    describeSessionDevice(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Version/18.0 Mobile Safari/604.1",
    ),
    { browser: "Safari", operatingSystem: "iOS", device: "mobile" },
  );
  assert.deepEqual(describeSessionDevice(null), {
    browser: null,
    operatingSystem: null,
    device: null,
  });
});
