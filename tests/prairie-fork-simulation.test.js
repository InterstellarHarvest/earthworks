import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  PRAIRIE_PROJECTS,
  advancePrairieDay,
  canStartPrairieProject,
  initialPrairieForkState,
  prairieGoals,
  prairieMetricTargets,
  prairieStructuralStateRequest,
  startPrairieProject,
} from "../src/prairie-fork-simulation.js";
import { prairieEcologicalCell } from "../src/prairie-fork-runtime-adapter.js";
import { resolveFutureAsset } from "../src/future-asset-resolver.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const document = JSON.parse(readFileSync(`${ROOT}assets/scenarios/contracts/prairie-fork-authoring.json`, "utf8"));
const manifest = JSON.parse(readFileSync(`${ROOT}assets/data/structural-assets.json`, "utf8"));

const advanceToDay = (state, day) => {
  while (state.day < day && !state.flags.failed) advancePrairieDay(state);
};

const recoveryPlan = [
  "nutrient-management",
  "cover-crops",
  "riparian-buffers",
  "wetland-restoration",
  "precision-irrigation",
  "storage-resilience",
  "compost-upgrade",
  "pesticide-remediation",
  "greenhouse-efficiency",
  "battery-microgrid",
  "wind-repower",
];

test("Prairie Fork unmanaged nutrient, water, soil, farm, habitat, and grid pressures worsen", () => {
  const state = initialPrairieForkState(document);
  const startingFunds = state.funds;
  advancePrairieDay(state);
  assert.equal(state.day, 1);
  assert.equal(state.funds, startingFunds + state.ledger.net);
  assert.ok(state.metrics.nutrientPollution > document.initialSimulation.metrics.nutrientPollution);
  assert.ok(state.metrics.waterQuality < document.initialSimulation.metrics.waterQuality);
  assert.ok(state.metrics.soilHealth < document.initialSimulation.metrics.soilHealth);
  assert.ok(state.metrics.farmViability < document.initialSimulation.metrics.farmViability);
  assert.ok(state.metrics.habitat < document.initialSimulation.metrics.habitat);
  assert.ok(state.metrics.gridReliability < document.initialSimulation.metrics.gridReliability);

  const unmanaged = initialPrairieForkState(document);
  advanceToDay(unmanaged, 365);
  assert.equal(unmanaged.flags.failed, true);
  assert.ok(unmanaged.day >= 225 && unmanaged.day <= 270);
});

test("treatment, greenhouse, market, and rural-service prerequisites are enforced", () => {
  const state = initialPrairieForkState(document);
  for (const id of ["treatment-upgrade", "greenhouse-efficiency", "farm-market-recovery", "rural-services"]) {
    assert.match(canStartPrairieProject(state, id).reason, /requires/i);
  }
  for (const id of [
    "nutrient-management",
    "precision-irrigation",
    "compost-upgrade",
    "grain-safety",
    "battery-microgrid",
    "grid-hardening",
  ]) {
    assert.equal(startPrairieProject(state, id).ok, true);
  }
  advanceToDay(state, 36);
  for (const id of ["treatment-upgrade", "greenhouse-efficiency", "farm-market-recovery", "rural-services"]) {
    assert.equal(canStartPrairieProject(state, id).ok, true, id);
  }
});

test("a funded agricultural-watershed plan can complete Prairie Fork", () => {
  const state = initialPrairieForkState(document);
  for (const id of [
    "nutrient-management",
    "cover-crops",
    "riparian-buffers",
    "wetland-restoration",
    "precision-irrigation",
    "storage-resilience",
    "compost-upgrade",
    "pesticide-remediation",
    "battery-microgrid",
    "wind-repower",
  ]) {
    assert.equal(startPrairieProject(state, id).ok, true, id);
  }
  advanceToDay(state, 32);
  assert.equal(startPrairieProject(state, "greenhouse-efficiency").ok, true);
  for (let guard = 0; guard < 300 && !state.flags.completed && !state.flags.failed; guard += 1) {
    advancePrairieDay(state);
  }
  assert.equal(state.flags.failed, false);
  assert.equal(state.flags.completed, true);
  assert.ok(prairieGoals(state).every(goal => goal.met));
  assert.ok(state.funds > -1000000);
  assert.ok(recoveryPlan.reduce((sum, id) => sum + PRAIRIE_PROJECTS[id].cost, 0) < document.initialSimulation.funds);
  const longTerm = { day: 365, completedProjects: recoveryPlan };
  longTerm.metrics = prairieMetricTargets(longTerm);
  assert.ok(prairieGoals(longTerm).every(goal => goal.met));
});

test("Prairie Fork ecology recovers river, banks, wetlands, fields, soil, and service campuses", () => {
  const state = initialPrairieForkState(document);
  assert.equal(prairieEcologicalCell(document, state, 10, 2).condition, "algae");
  assert.equal(prairieEcologicalCell(document, state, 9, 2).condition, "eroded");
  assert.equal(prairieEcologicalCell(document, state, 7, 14).condition, "degraded");
  assert.equal(prairieEcologicalCell(document, state, 2, 6).condition, "bare");
  assert.equal(prairieEcologicalCell(document, state, 1, 13).condition, "bare");
  assert.equal(prairieEcologicalCell(document, state, 18, 1).condition, "contaminated");
  assert.equal(prairieEcologicalCell(document, state, 13, 6).condition, "cracked");
  state.completedProjects.push(
    "riparian-buffers",
    "wetland-restoration",
    "cover-crops",
    "pesticide-remediation",
    "rural-services",
  );
  state.metrics.waterQuality = 80;
  assert.equal(prairieEcologicalCell(document, state, 10, 2).condition, "clean");
  assert.equal(prairieEcologicalCell(document, state, 9, 2).condition, "living-shore-restored");
  assert.equal(prairieEcologicalCell(document, state, 7, 14).condition, "restored");
  assert.equal(prairieEcologicalCell(document, state, 2, 6).condition, "growing");
  assert.equal(prairieEcologicalCell(document, state, 1, 13).condition, "remediated");
  assert.equal(prairieEcologicalCell(document, state, 18, 1).condition, "remediated");
  assert.equal(prairieEcologicalCell(document, state, 13, 6).condition, "repaired");
});

test("structural requests transition farm, water, waste, health, housing, and grid assets", () => {
  const state = initialPrairieForkState(document);
  for (const object of document.objects) {
    const selection = resolveFutureAsset(
      manifest,
      object.assetFamily,
      prairieStructuralStateRequest(document, state, object),
    );
    assert.ok(selection.asset);
  }
  const compost = document.objects.find(object => object.id === "organics-coop");
  assert.equal(
    resolveFutureAsset(manifest, compost.assetFamily, prairieStructuralStateRequest(document, state, compost)).state,
    "poorly-managed",
  );
  state.completedProjects.push("compost-upgrade");
  assert.equal(
    resolveFutureAsset(manifest, compost.assetFamily, prairieStructuralStateRequest(document, state, compost)).state,
    "upgraded",
  );
  const clinic = document.objects.find(object => object.id === "farm-clinic");
  state.completedProjects.push("rural-services");
  assert.equal(
    resolveFutureAsset(manifest, clinic.assetFamily, prairieStructuralStateRequest(document, state, clinic)).state,
    "resilient-upgraded",
  );
});

test("every Prairie Fork project has positive cost, duration, and declared effects", () => {
  for (const project of Object.values(PRAIRIE_PROJECTS)) {
    assert.ok(project.cost > 0);
    assert.ok(project.days > 0);
    assert.ok(project.dailyCost >= 0);
    assert.ok(Object.keys(project.effects).length > 0);
  }
  assert.ok(
    Object.values(PRAIRIE_PROJECTS).reduce((sum, project) => sum + project.cost, 0)
      > document.initialSimulation.funds,
  );
});
