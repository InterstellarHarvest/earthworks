import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  moveFocus,
  riverbendTargetInDirection,
} from "../src/riverbend-accessibility.js";

const targets = [
  { id: "north", x: 20, y: 10 },
  { id: "center", x: 40, y: 40 },
  { id: "east", x: 75, y: 42 },
  { id: "south", x: 44, y: 80 },
];

test("Riverbend map navigation follows visual direction with deterministic entry", () => {
  assert.equal(riverbendTargetInDirection(targets, "center", "ArrowRight").id, "east");
  assert.equal(riverbendTargetInDirection(targets, "center", "ArrowUp").id, "north");
  assert.equal(riverbendTargetInDirection(targets, "center", "ArrowDown").id, "south");
  assert.equal(riverbendTargetInDirection(targets, null, "ArrowRight").id, "north");
  assert.equal(riverbendTargetInDirection(targets, null, "ArrowLeft").id, "south");
  assert.equal(riverbendTargetInDirection(targets, "center", "Enter"), null);
});

test("Riverbend composite controls wrap arrow focus and support Home and End", () => {
  const items = ["first", "second", "third"];
  assert.equal(moveFocus(items, "first", "ArrowLeft"), "third");
  assert.equal(moveFocus(items, "third", "ArrowDown"), "first");
  assert.equal(moveFocus(items, "second", "Home"), "first");
  assert.equal(moveFocus(items, "second", "End"), "third");
  assert.equal(moveFocus(items, "second", "Enter"), null);
});

test("Riverbend page exposes named keyboard widgets, focus-managed dialogs, and reduced motion", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const main = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../styles-polish.css", import.meta.url), "utf8");
  const verifier = readFileSync(new URL("../scripts/verify-riverbend-accessibility.mjs", import.meta.url), "utf8");

  assert.match(html, /id="game-canvas"[^>]+tabindex="0"[^>]+role="application"/);
  assert.match(html, /id="map-selection-status"[^>]+role="status"[^>]+aria-live="polite"/);
  assert.match(html, /id="game-modal"[^>]+aria-labelledby="modal-title"[^>]+tabindex="-1"/);
  assert.match(html, /id="game-notice"[^>]+role="status"[^>]+aria-live="polite"/);
  assert.match(main, /riverbendTargetInDirection/);
  assert.match(main, /containTabFocus/);
  assert.match(main, /prefers-reduced-motion: reduce/);
  assert.match(main, /renderTime=reducedMotion\?0:time/);
  assert.match(styles, /#game-canvas:focus-visible/);
  assert.match(styles, /animation: none !important/);
  assert.match(verifier, /reducedMotion: "reduce"/);
  assert.match(verifier, /modal-focus, advisor tabs/);
});
