import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const source = readFileSync(`${ROOT}scripts/verify-production-browser-matrix.mjs`, "utf8");

test("production browser verifier keeps the required engine, route, and hosting matrix", () => {
  for (const engine of ["chromium", "firefox", "webkit"]) {
    assert.match(source, new RegExp(`"${engine}"`));
  }
  for (const route of ["riverbend", "scenario-library", "authored-scenario"]) {
    assert.match(source, new RegExp(`id: "${route}"`));
  }
  assert.match(source, /id: "desktop"/);
  assert.match(source, /id: "phone"/);
  assert.match(source, /const SUBPATH = "\/Earthworks"/);
});

test("production browser verifier covers rendering, input, motion, storage, and errors", () => {
  assert.match(source, /getImageData/);
  assert.match(source, /page\.keyboard\.press/);
  assert.match(source, /prefers-reduced-motion/);
  assert.match(source, /localStorage/);
  assert.match(source, /pageerror/);
  assert.match(source, /requestfailed/);
  assert.match(source, /message\.type\(\) === "error"/);
  assert.match(source, /status: "unavailable"/);
});

test("production browser verifier uses Firefox-compatible phone emulation", () => {
  assert.match(source, /function browserContextOptions/);
  assert.match(source, /engine !== "firefox"/);
  assert.match(source, /browserContextOptions\(engine, viewport\)/);
  assert.match(source, /browserContextOptions\(engine, \{/);
});
