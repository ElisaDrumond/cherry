import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { URL } from "node:url";

const cssUrl = new URL("../src/shared/styles/styles.css", import.meta.url);
const css = await readFile(cssUrl, "utf8");
const root = css.match(/:root\s*\{([^}]+)\}/)?.[1] ?? "";
const tokens = new Map(
  [...root.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((match) => [
    match[1],
    match[2],
  ]),
);

function color(token, visited = new Set()) {
  assert.ok(!visited.has(token), `Circular token: ${token}`);
  visited.add(token);
  const value = tokens.get(token);
  assert.ok(value, `Missing token: ${token}`);
  const alias = value.match(/^var\(--([\w-]+)\)$/);
  if (alias) return color(alias[1], visited);
  assert.match(value, /^#[\da-f]{6}$/i);
  return value;
}

function luminance(hex) {
  const channels = [1, 3, 5].map((index) => {
    const channel = parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

test("canonical palette matches the approved brand", () => {
  const approved = {
    "brand-900": "#451322",
    "brand-700": "#861f38",
    "brand-500": "#bc344a",
    "brand-200": "#d9b9bd",
    "surface-200": "#e9e1d8",
    "surface-100": "#faf8f5",
    "text-primary": "#242021",
  };
  for (const [token, expected] of Object.entries(approved)) {
    assert.equal(color(token).toLowerCase(), expected);
  }
  for (const token of Object.keys(approved)) {
    const declarations = [...root.matchAll(new RegExp(`--${token}:`, "g"))];
    assert.equal(declarations.length, 1);
  }
});

test("semantic token pairs meet WCAG AA contrast targets", () => {
  const pairs = [
    ["text-primary", "surface-100", 4.5],
    ["text-secondary", "surface-100", 4.5],
    ["text-secondary", "surface-200", 4.5],
    ["text-secondary", "surface-hover", 4.5],
    ["text-primary", "surface-selected", 4.5],
    ["brand-900", "surface-100", 4.5],
    ["action", "on-action", 4.5],
    ["action-hover", "on-action", 4.5],
    ["brand-200", "brand-900", 4.5],
    ["surface-100", "brand-700", 4.5],
    ["success-text", "success-bg", 4.5],
    ["warning-text", "warning-bg", 4.5],
    ["success-text", "panel", 4.5],
    ["warning-text", "panel", 4.5],
    ["error-text", "error-bg", 4.5],
    ["control-border", "surface-100", 3],
    ["control-border", "surface-200", 3],
    ["control-border", "panel", 3],
    ["focus", "surface-100", 3],
    ["focus", "panel", 3],
  ];
  for (const [foreground, background, minimum] of pairs) {
    const [light, dark] = [
      luminance(color(foreground)),
      luminance(color(background)),
    ].sort((a, b) => b - a);
    const ratio = (light + 0.05) / (dark + 0.05);
    assert.ok(
      ratio >= minimum,
      `${foreground}/${background}: ${ratio.toFixed(2)} < ${minimum}`,
    );
  }
});
