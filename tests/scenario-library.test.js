import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AUTHORED_SCENARIO_RUNTIME_IDS } from "../src/authored-scenario-runtime-catalog.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const library = readFileSync(`${ROOT}scenarios/index.html`, "utf8");
const game = readFileSync(`${ROOT}index.html`, "utf8");
const main = readFileSync(`${ROOT}src/main.js`, "utf8");

test("production scenario library routes Riverbend and every authored runtime", () => {
  assert.match(library, /Municipal contracts/);
  assert.match(library, /earthworks-riverbend-v1/);
  assert.match(library, /AUTHORED_SCENARIO_RUNTIME_IDS/);
  assert.match(library, /inspectAuthoredScenarioSession/);
  assert.match(library, /play\/\?scenario=/);
  assert.match(library, /shared production player/);
  assert.match(library, /Save needs attention/);
  assert.match(library, /independent local session/i);
  assert.equal(AUTHORED_SCENARIO_RUNTIME_IDS.length, 7);
});

test("Riverbend exposes the production scenario library", () => {
  assert.match(game, /id="scenarios-button"/);
  assert.match(game, /id="intro-scenarios-button"/);
  assert.match(main, /openScenarioLibrary/);
  assert.match(main, /location\.href="scenarios\/"/);
});
