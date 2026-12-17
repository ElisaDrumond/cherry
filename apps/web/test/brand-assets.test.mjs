import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { URL } from "node:url";

const brand = new URL("../../../docs/brand/", import.meta.url);

async function svg(name) {
  return readFile(new URL(name, brand), "utf8");
}

function paths(source) {
  return [...source.matchAll(/<path\b[^>]*\bd="([^"]+)"/g)].map(
    (match) => match[1],
  );
}

test("approved vector variants preserve geometry and accessible metadata", async () => {
  const logo = await svg("logo.svg");
  const inverse = await svg("logo-inverse.svg");
  const monogram = await svg("monogram.svg");
  const icon = await svg("app-icon.svg");
  for (const source of [logo, inverse, monogram, icon]) {
    assert.match(source, /role="img"/);
    assert.match(source, /aria-label="Cherry/);
    assert.match(source, /<title>Cherry/);
    assert.doesNotMatch(source, /<(?:text|image|script|foreignObject)\b/i);
    assert.doesNotMatch(source, /\b(?:href|onload)\s*=/i);
  }
  assert.match(logo, /viewBox="0 0 2940 1050"/);
  assert.match(inverse, /viewBox="0 0 2940 1050"/);
  assert.match(monogram, /viewBox="0 0 800 800"/);
  assert.match(icon, /viewBox="0 0 800 800"/);
  assert.equal(paths(logo).length, 7);
  assert.deepEqual(paths(logo), paths(inverse));
  assert.equal(paths(monogram).length, 2);
  assert.deepEqual(paths(monogram), paths(icon));
  assert.match(logo, /fill="#451322"/);
  assert.match(inverse, /fill="#FAF8F5"/);
  assert.match(monogram, /fill="#451322"/);
  assert.match(icon, /<rect[^>]*fill="#451322"/);
  assert.match(icon, /<g[^>]*fill="#FAF8F5"/);
});
