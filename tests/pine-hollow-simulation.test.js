import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  PINE_PROJECTS,
  advancePineDay,
  canStartPineProject,
  initialPineHollowState,
  pineGoals,
  pineMetricTargets,
  pineStructuralStateRequest,
  startPineProject,
} from "../src/pine-hollow-simulation.js";
import { pineEcologicalCell } from "../src/pine-hollow-runtime-adapter.js";
import { resolveFutureAsset } from "../src/future-asset-resolver.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const document = JSON.parse(readFileSync(`${ROOT}assets/scenarios/contracts/pine-hollow-authoring.json`, "utf8"));
const manifest = JSON.parse(readFileSync(`${ROOT}assets/data/structural-assets.json`, "utf8"));

const advanceToDay = (state, day) => {
  while (state.day < day && !state.flags.failed) advancePineDay(state);
};

const recoveryPlan = [
  "forest-thinning",
  "prescribed-fire",
  "forest-restoration",
  "riparian-buffers",
  "slope-stabilization",
  "farm-soil-conservation",
  "greenhouse-efficiency",
  "hydro-fish-passage",
  "emergency-services",
  "battery-microgrid",
  "grid-hardening",
];

test("Pine Hollow unmanaged fire, watershed, farm, and readiness pressures worsen", () => {
  const state = initialPineHollowState(document);
  const startingFunds = state.funds;
  advancePineDay(state);
  assert.equal(state.day, 1);
  assert.equal(state.funds, startingFunds + state.ledger.net);
  assert.ok(state.metrics.wildfireRisk > document.initialSimulation.metrics.wildfireRisk);
  assert.ok(state.metrics.waterQuality < document.initialSimulation.metrics.waterQuality);
  assert.ok(state.metrics.watershedHealth < document.initialSimulation.metrics.watershedHealth);
  assert.ok(state.metrics.farmResilience < document.initialSimulation.metrics.farmResilience);
  assert.ok(state.metrics.emergencyReadiness < document.initialSimulation.metrics.emergencyReadiness);

  const unmanaged = initialPineHollowState(document);
  advanceToDay(unmanaged, 365);
  assert.equal(unmanaged.flags.failed, true);
  assert.ok(unmanaged.day >= 265 && unmanaged.day <= 310);
});

test("prescribed fire, greenhouse, and emergency prerequisites are enforced", () => {
  const state = initialPineHollowState(document);
  assert.match(canStartPineProject(state, "prescribed-fire").reason, /requires/i);
  assert.match(canStartPineProject(state, "greenhouse-efficiency").reason, /requires/i);
  assert.match(canStartPineProject(state, "emergency-services").reason, /requires/i);
  for (const id of ["forest-thinning", "farm-soil-conservation", "battery-microgrid", "grid-hardening"]) {
    assert.equal(startPineProject(state, id).ok, true);
  }
  advanceToDay(state, 36);
  assert.equal(canStartPineProject(state, "prescribed-fire").ok, true);
  assert.equal(canStartPineProject(state, "greenhouse-efficiency").ok, true);
  assert.equal(canStartPineProject(state, "emergency-services").ok, true);
});

test("a funded forest and watershed plan can complete Pine Hollow", () => {
  const state = initialPineHollowState(document);
  for (const id of [
    "forest-thinning",
    "forest-restoration",
    "riparian-buffers",
    "slope-stabilization",
    "farm-soil-conservation",
    "hydro-fish-passage",
    "battery-microgrid",
    "grid-hardening",
  ]) {
    assert.equal(startPineProject(state, id).ok, true, id);
  }
  advanceToDay(state, 36);
  for (const id of ["prescribed-fire", "greenhouse-efficiency", "emergency-services"]) {
    assert.equal(startPineProject(state, id).ok, true, id);
  }
  for (let guard = 0; guard < 300 && !state.flags.completed && !state.flags.failed; guard += 1) {
    advancePineDay(state);
  }
  assert.equal(state.flags.failed, false);
  assert.equal(state.flags.completed, true);
  assert.ok(pineGoals(state).every(goal => goal.met));
  assert.ok(state.funds > -1000000);
  assert.ok(recoveryPlan.reduce((sum, id) => sum + PINE_PROJECTS[id].cost, 0) < document.initialSimulation.funds);
  const longTerm = { day: 365, completedProjects: recoveryPlan };
  longTerm.metrics = pineMetricTargets(longTerm);
  assert.ok(pineGoals(longTerm).every(goal => goal.met));
});

test("Pine Hollow ecology recovers forest, water, slope, farms, and response campuses", () => {
  const state = initialPineHollowState(document);
  assert.equal(pineEcologicalCell(document, state, 1, 1).condition, "burned");
  assert.equal(pineEcologicalCell(document, state, 5, 1).condition, "damaged");
  assert.equal(pineEcologicalCell(document, state, 10, 2).condition, "polluted");
  assert.equal(pineEcologicalCell(document, state, 6, 16).condition, "bare");
  assert.equal(pineEcologicalCell(document, state, 17, 2).condition, "drought");
  assert.equal(pineEcologicalCell(document, state, 17, 6).condition, "cracked");
  state.completedProjects.push(
    "forest-restoration",
    "slope-stabilization",
    "farm-soil-conservation",
    "emergency-services",
  );
  state.metrics.waterQuality = 80;
  assert.equal(pineEcologicalCell(document, state, 1, 1).condition, "regrowing");
  assert.equal(pineEcologicalCell(document, state, 5, 1).condition, "healthy");
  assert.equal(pineEcologicalCell(document, state, 10, 2).condition, "clean");
  assert.equal(pineEcologicalCell(document, state, 6, 16).condition, "remediated");
  assert.equal(pineEcologicalCell(document, state, 17, 2).condition, "growing");
  assert.equal(pineEcologicalCell(document, state, 17, 6).condition, "repaired");
});

test("structural requests transition watershed, emergency, farm, and grid assets", () => {
  const state = initialPineHollowState(document);
  for (const object of document.objects) {
    const selection = resolveFutureAsset(
      manifest,
      object.assetFamily,
      pineStructuralStateRequest(document, state, object),
    );
    assert.ok(selection.asset);
  }
  const station = document.objects.find(object => object.id === "ridge-fire-station");
  assert.equal(
    resolveFutureAsset(manifest, station.assetFamily, pineStructuralStateRequest(document, state, station)).state,
    "damaged",
  );
  state.completedProjects.push("emergency-services");
  assert.equal(
    resolveFutureAsset(manifest, station.assetFamily, pineStructuralStateRequest(document, state, station)).state,
    "resilient-upgraded",
  );
  const grain = document.objects.find(object => object.id === "north-grain");
  state.completedProjects.push("grain-safety");
  assert.equal(
    resolveFutureAsset(manifest, grain.assetFamily, pineStructuralStateRequest(document, state, grain)).state,
    "dust-control-upgrade",
  );
});

test("every Pine Hollow project has positive cost, duration, and declared effects", () => {
  for (const project of Object.values(PINE_PROJECTS)) {
    assert.ok(project.cost > 0);
    assert.ok(project.days > 0);
    assert.ok(project.dailyCost >= 0);
    assert.ok(Object.keys(project.effects).length > 0);
  }
  assert.ok(
    Object.values(PINE_PROJECTS).reduce((sum, project) => sum + project.cost, 0)
      > document.initialSimulation.funds,
  );
});
