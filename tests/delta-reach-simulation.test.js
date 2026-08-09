import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  DELTA_PROJECTS,
  advanceDeltaDay,
  canStartDeltaProject,
  deltaGoals,
  deltaMetricTargets,
  deltaStructuralStateRequest,
  initialDeltaReachState,
  startDeltaProject,
} from "../src/delta-reach-simulation.js";
import { deltaEcologicalCell } from "../src/delta-reach-runtime-adapter.js";
import { resolveFutureAsset } from "../src/future-asset-resolver.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const document = JSON.parse(readFileSync(`${ROOT}assets/scenarios/contracts/delta-reach-authoring.json`, "utf8"));
const manifest = JSON.parse(readFileSync(`${ROOT}assets/data/structural-assets.json`, "utf8"));

const advanceToDay = (state, day) => {
  while (state.day < day && !state.flags.failed) advanceDeltaDay(state);
};

const recoveryPlan = [
  "pump-upgrade",
  "storage-resilience",
  "wetland-reconnection",
  "living-shoreline",
  "green-streets",
  "shelter-retrofit",
  "grid-hardening",
  "housing-repair",
  "fish-passage",
  "forest-watershed",
];

test("Delta Reach unmanaged flood, habitat, and grid pressures worsen daily", () => {
  const state = initialDeltaReachState(document);
  const startingFunds = state.funds;
  advanceDeltaDay(state);
  assert.equal(state.day, 1);
  assert.equal(state.funds, startingFunds + state.ledger.net);
  assert.ok(state.metrics.floodRisk > document.initialSimulation.metrics.floodRisk);
  assert.ok(state.metrics.habitat < document.initialSimulation.metrics.habitat);
  assert.ok(state.metrics.gridReliability < document.initialSimulation.metrics.gridReliability);

  const unmanaged = initialDeltaReachState(document);
  advanceToDay(unmanaged, 365);
  assert.equal(unmanaged.flags.failed, true);
  assert.ok(unmanaged.day >= 225 && unmanaged.day <= 270);
});

test("Delta Reach recovery work follows flood-control and habitat prerequisites", () => {
  const state = initialDeltaReachState(document);
  for (const id of ["storage-resilience", "response-yard-resilience", "fish-passage"]) {
    assert.match(canStartDeltaProject(state, id).reason, /requires/i);
  }
  assert.equal(startDeltaProject(state, "pump-upgrade").ok, true);
  assert.equal(startDeltaProject(state, "wetland-reconnection").ok, true);
  assert.equal(startDeltaProject(state, "shelter-retrofit").ok, true);
  advanceToDay(state, 38);
  for (const id of ["storage-resilience", "response-yard-resilience", "fish-passage"]) {
    assert.equal(canStartDeltaProject(state, id).ok, true, id);
  }
});

test("a funded multi-system plan can complete Delta Reach", () => {
  const state = initialDeltaReachState(document);
  for (const id of recoveryPlan.filter(id => !["storage-resilience", "fish-passage"].includes(id))) {
    assert.equal(startDeltaProject(state, id).ok, true, id);
  }
  advanceToDay(state, 38);
  assert.equal(startDeltaProject(state, "storage-resilience").ok, true);
  assert.equal(startDeltaProject(state, "fish-passage").ok, true);
  for (let guard = 0; guard < 300 && !state.flags.completed && !state.flags.failed; guard += 1) {
    advanceDeltaDay(state);
  }
  assert.equal(state.flags.failed, false);
  assert.equal(state.flags.completed, true);
  assert.ok(deltaGoals(state).every(goal => goal.met));
  assert.ok(state.funds > -1000000);
  assert.ok(recoveryPlan.reduce((sum, id) => sum + DELTA_PROJECTS[id].cost, 0) <= document.initialSimulation.funds);
  const longTerm = { day: 365, completedProjects: recoveryPlan };
  longTerm.metrics = deltaMetricTargets(longTerm);
  assert.ok(deltaGoals(longTerm).every(goal => goal.met));
});

test("Delta Reach ecological states cover the three previously unused families", () => {
  const state = initialDeltaReachState(document);
  assert.equal(deltaEcologicalCell(document, state, 8, 4).condition, "eroded");
  assert.equal(deltaEcologicalCell(document, state, 2, 2).condition, "damaged");
  assert.equal(deltaEcologicalCell(document, state, 2, 11).condition, "flooded");
  state.completedProjects.push("living-shoreline", "forest-watershed", "green-streets");
  assert.equal(deltaEcologicalCell(document, state, 8, 4).condition, "living-shore-restored");
  assert.equal(deltaEcologicalCell(document, state, 2, 2).condition, "regrowing");
  assert.equal(deltaEcologicalCell(document, state, 2, 11).condition, "permeable");
});

test("structural requests transition damaged facilities through shared manifest states", () => {
  const state = initialDeltaReachState(document);
  for (const object of document.objects) {
    const selection = resolveFutureAsset(
      manifest,
      object.assetFamily,
      deltaStructuralStateRequest(document, state, object),
    );
    assert.ok(selection.asset);
  }
  const shelter = document.objects.find(object => object.id === "west-shelter");
  assert.equal(
    resolveFutureAsset(manifest, shelter.assetFamily, deltaStructuralStateRequest(document, state, shelter)).state,
    "damaged",
  );
  state.completedProjects.push("shelter-retrofit");
  assert.equal(
    resolveFutureAsset(manifest, shelter.assetFamily, deltaStructuralStateRequest(document, state, shelter)).state,
    "resilient-upgraded",
  );
});

test("every Delta Reach project has positive cost, duration, and effects", () => {
  for (const project of Object.values(DELTA_PROJECTS)) {
    assert.ok(project.cost > 0);
    assert.ok(project.days > 0);
    assert.ok(project.dailyCost >= 0);
    assert.ok(Object.keys(project.effects).length > 0);
  }
  assert.ok(
    Object.values(DELTA_PROJECTS).reduce((sum, project) => sum + project.cost, 0)
      > document.initialSimulation.funds,
  );
});
