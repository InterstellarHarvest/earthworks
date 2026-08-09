import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  authoredObjectInspection,
  authoredScenarioGuidance,
} from "../src/authored-scenario-inspection.js";
import { authoredScenarioRuntimeDefinition } from "../src/authored-scenario-runtime-catalog.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const document = JSON.parse(readFileSync(`${ROOT}assets/scenarios/contracts/harbor-loop-authoring.json`, "utf8"));
const definition = authoredScenarioRuntimeDefinition("harbor-loop");
const state = definition.initialState(document);

test("authored inspection reports visible object and structural-state facts", () => {
  const object = document.objects.find(candidate => candidate.id === "sewage-works");
  const inspection = authoredObjectInspection(document, state, definition.adapter, object);
  assert.equal(inspection.name, "Harbor Loop Water Reclamation Plant");
  assert.equal(inspection.family, "Wastewater Treatment");
  assert.equal(inspection.structuralState, "Polluting Overflow");
  assert.equal(inspection.footprint, "2×2");
  assert.equal(inspection.coordinates, "12, 11");
  assert.match(inspection.description, /overloaded treatment plant/);
});

test("authored guidance selects the first unmet documented goal and recent activity", () => {
  const guidance = authoredScenarioGuidance(document, definition, state);
  assert.match(guidance.headline, /materials in use/);
  assert.equal(guidance.priority, "Reach at least 70% material diversion");
  assert.equal(guidance.goalsMet, 0);
  assert.equal(guidance.goalCount, 4);
  assert.match(guidance.recentActivity, /contract opened/);
});
