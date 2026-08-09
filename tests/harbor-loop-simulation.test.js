import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  HARBOR_PROJECTS,
  advanceHarborDay,
  canStartHarborProject,
  harborGoals,
  harborMetricTargets,
  harborStructuralStateRequest,
  initialHarborLoopState,
  startHarborProject,
} from "../src/harbor-loop-simulation.js";
import { resolveFutureAsset } from "../src/future-asset-resolver.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const document = JSON.parse(readFileSync(`${ROOT}assets/scenarios/contracts/harbor-loop-authoring.json`, "utf8"));
const manifest = JSON.parse(readFileSync(`${ROOT}assets/data/structural-assets.json`, "utf8"));

const runUntilIdle = state => {
  while (state.activeProjects.length && !state.flags.failed) advanceHarborDay(state);
};

const recoveryPlan = [
  "wastewater-upgrade",
  "landfill-transition",
  "recycling-expansion",
  "compost-controls",
  "hazardous-remediation",
  "repair-reuse-program",
  "wetland-restoration",
];

test("Harbor Loop daily accounting and unmanaged pressures advance", () => {
  const state = initialHarborLoopState(document);
  const startingFunds = state.funds;
  const startingDate = state.date;
  advanceHarborDay(state);
  assert.equal(state.day, 1);
  assert.notEqual(state.date, startingDate);
  assert.equal(state.funds, startingFunds + state.ledger.net);
  assert.ok(state.metrics.canalHealth < document.initialSimulation.metrics.canalHealth);
  assert.ok(state.metrics.landfillPressure > document.initialSimulation.metrics.landfillPressure);

  const unmanaged = initialHarborLoopState(document);
  while (!unmanaged.flags.failed) advanceHarborDay(unmanaged);
  assert.ok(unmanaged.day >= 285 && unmanaged.day <= 330);
});

test("landfill and wetland transitions enforce cleanup prerequisites", () => {
  const state = initialHarborLoopState(document);
  assert.match(canStartHarborProject(state, "landfill-transition").reason, /requires/i);
  assert.match(canStartHarborProject(state, "wetland-restoration").reason, /requires/i);
  assert.equal(startHarborProject(state, "recycling-expansion").ok, true);
  assert.equal(startHarborProject(state, "compost-controls").ok, true);
  assert.equal(startHarborProject(state, "wastewater-upgrade").ok, true);
  runUntilIdle(state);
  assert.equal(canStartHarborProject(state, "landfill-transition").ok, true);
  assert.equal(canStartHarborProject(state, "wetland-restoration").ok, true);
});

test("a funded circular-economy recovery plan can complete Harbor Loop", () => {
  const state = initialHarborLoopState(document);
  for (const id of [
    "recycling-expansion",
    "compost-controls",
    "repair-reuse-program",
    "wastewater-upgrade",
    "hazardous-remediation",
  ]) {
    assert.equal(startHarborProject(state, id).ok, true, id);
  }
  runUntilIdle(state);
  assert.equal(startHarborProject(state, "landfill-transition").ok, true);
  assert.equal(startHarborProject(state, "wetland-restoration").ok, true);
  for (let guard = 0; guard < 300 && !state.flags.completed && !state.flags.failed; guard += 1) {
    advanceHarborDay(state);
  }
  assert.equal(state.flags.failed, false);
  assert.equal(state.flags.completed, true);
  assert.ok(harborGoals(state).every(goal => goal.met));
  assert.ok(state.funds > -1000000);
  assert.ok(recoveryPlan.reduce((sum, id) => sum + HARBOR_PROJECTS[id].cost, 0) < document.initialSimulation.funds);
  const longTerm = { day: 365, completedProjects: recoveryPlan };
  longTerm.metrics = harborMetricTargets(longTerm);
  assert.ok(harborGoals(longTerm).every(goal => goal.met));
});

test("structural requests follow project completion and resolve manifest states", () => {
  const state = initialHarborLoopState(document);
  for (const object of document.objects) {
    const request = harborStructuralStateRequest(document, state, object);
    const selection = resolveFutureAsset(manifest, object.assetFamily, request);
    assert.ok(selection.asset);
  }
  const treatment = document.objects.find(object => object.id === "sewage-works");
  assert.equal(
    resolveFutureAsset(manifest, treatment.assetFamily, harborStructuralStateRequest(document, state, treatment)).state,
    "polluting-overflow",
  );
  state.completedProjects.push("wastewater-upgrade");
  assert.equal(
    resolveFutureAsset(manifest, treatment.assetFamily, harborStructuralStateRequest(document, state, treatment)).state,
    "upgraded",
  );
  assert.equal(
    resolveFutureAsset(
      manifest,
      treatment.assetFamily,
      harborStructuralStateRequest(document, state, treatment, { authoringForce: true }),
    ).source,
    "forcedState",
  );
});

test("every Harbor Loop project has positive cost, duration, and declared effects", () => {
  for (const project of Object.values(HARBOR_PROJECTS)) {
    assert.ok(project.cost > 0);
    assert.ok(project.days > 0);
    assert.ok(project.dailyCost >= 0);
    assert.ok(Object.keys(project.effects).length > 0);
  }
  assert.ok(
    Object.values(HARBOR_PROJECTS).reduce((sum, project) => sum + project.cost, 0)
      > document.initialSimulation.funds,
  );
});
