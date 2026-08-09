import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  SUNSTONE_PROJECTS,
  advanceSunstoneDay,
  canStartSunstoneProject,
  initialSunstoneHeightsState,
  startSunstoneProject,
  sunstoneGoals,
  sunstoneMetricTargets,
  sunstoneStructuralStateRequest,
} from "../src/sunstone-heights-simulation.js";
import { sunstoneEcologicalCell } from "../src/sunstone-heights-runtime-adapter.js";
import { resolveFutureAsset } from "../src/future-asset-resolver.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const document = JSON.parse(readFileSync(`${ROOT}assets/scenarios/contracts/sunstone-heights-authoring.json`, "utf8"));
const manifest = JSON.parse(readFileSync(`${ROOT}assets/data/structural-assets.json`, "utf8"));

const advanceToDay = (state, day) => {
  while (state.day < day && !state.flags.failed) advanceSunstoneDay(state);
};

const recoveryPlan = [
  "urban-canopy",
  "cool-streets",
  "clinic-resilience",
  "cooling-centers",
  "fire-ems-resilience",
  "housing-retrofits",
  "building-efficiency",
  "heat-safe-transit",
  "battery-microgrid",
  "shade-public-works",
  "clean-air-program",
];

test("Sunstone Heights unmanaged heat, health, cooling, housing, and air pressures worsen", () => {
  const state = initialSunstoneHeightsState(document);
  const startingFunds = state.funds;
  advanceSunstoneDay(state);
  assert.equal(state.day, 1);
  assert.equal(state.funds, startingFunds + state.ledger.net);
  assert.ok(state.metrics.heatExposure > document.initialSimulation.metrics.heatExposure);
  assert.ok(state.metrics.healthCapacity < document.initialSimulation.metrics.healthCapacity);
  assert.ok(state.metrics.coolingAccess < document.initialSimulation.metrics.coolingAccess);
  assert.ok(state.metrics.housingSafety < document.initialSimulation.metrics.housingSafety);
  assert.ok(state.metrics.airQuality < document.initialSimulation.metrics.airQuality);

  const unmanaged = initialSunstoneHeightsState(document);
  advanceToDay(unmanaged, 365);
  assert.equal(unmanaged.flags.failed, true);
  assert.ok(unmanaged.day >= 240 && unmanaged.day <= 285);
});

test("cooling centers require clinic and battery resilience", () => {
  const state = initialSunstoneHeightsState(document);
  assert.match(canStartSunstoneProject(state, "cooling-centers").reason, /requires/i);
  assert.equal(startSunstoneProject(state, "clinic-resilience").ok, true);
  assert.equal(startSunstoneProject(state, "battery-microgrid").ok, true);
  advanceToDay(state, 34);
  assert.equal(canStartSunstoneProject(state, "cooling-centers").ok, true);
});

test("a funded heat-health plan can complete Sunstone Heights", () => {
  const state = initialSunstoneHeightsState(document);
  for (const id of [
    "urban-canopy",
    "cool-streets",
    "clinic-resilience",
    "fire-ems-resilience",
    "housing-retrofits",
    "building-efficiency",
    "heat-safe-transit",
    "battery-microgrid",
    "clean-air-program",
  ]) {
    assert.equal(startSunstoneProject(state, id).ok, true, id);
  }
  advanceToDay(state, 36);
  assert.equal(startSunstoneProject(state, "cooling-centers").ok, true);
  assert.equal(startSunstoneProject(state, "shade-public-works").ok, true);
  for (let guard = 0; guard < 300 && !state.flags.completed && !state.flags.failed; guard += 1) {
    advanceSunstoneDay(state);
  }
  assert.equal(state.flags.failed, false);
  assert.equal(state.flags.completed, true);
  assert.ok(sunstoneGoals(state).every(goal => goal.met));
  assert.ok(state.funds > -1000000);
  assert.ok(recoveryPlan.reduce((sum, id) => sum + SUNSTONE_PROJECTS[id].cost, 0) < document.initialSimulation.funds);
  const longTerm = { day: 365, completedProjects: recoveryPlan };
  longTerm.metrics = sunstoneMetricTargets(longTerm);
  assert.ok(sunstoneGoals(longTerm).every(goal => goal.met));
});

test("Sunstone Heights canopy and public-space surfaces recover", () => {
  const state = initialSunstoneHeightsState(document);
  assert.equal(sunstoneEcologicalCell(document, state, 1, 1).condition, "sparse");
  assert.equal(sunstoneEcologicalCell(document, state, 2, 6).condition, "cracked");
  state.completedProjects.push("urban-canopy", "cool-streets");
  assert.equal(sunstoneEcologicalCell(document, state, 1, 1).condition, "healthy");
  assert.equal(sunstoneEcologicalCell(document, state, 2, 6).condition, "permeable");
  assert.equal(sunstoneEcologicalCell(document, state, 8, 2), null);
});

test("structural requests transition health, cooling, housing, mobility, and grid assets", () => {
  const state = initialSunstoneHeightsState(document);
  for (const object of document.objects) {
    const selection = resolveFutureAsset(
      manifest,
      object.assetFamily,
      sunstoneStructuralStateRequest(document, state, object),
    );
    assert.ok(selection.asset);
  }
  const shelter = document.objects.find(object => object.id === "cooling-shelter");
  assert.equal(
    resolveFutureAsset(manifest, shelter.assetFamily, sunstoneStructuralStateRequest(document, state, shelter)).state,
    "damaged",
  );
  state.completedProjects.push("cooling-centers");
  assert.equal(
    resolveFutureAsset(manifest, shelter.assetFamily, sunstoneStructuralStateRequest(document, state, shelter)).state,
    "resilient-upgraded",
  );
  const housing = document.objects.find(object => object.id === "terrace-tower");
  state.completedProjects.push("housing-retrofits");
  assert.equal(
    resolveFutureAsset(manifest, housing.assetFamily, sunstoneStructuralStateRequest(document, state, housing)).state,
    "energy-retrofit",
  );
});

test("every Sunstone Heights project has positive cost, duration, and declared effects", () => {
  for (const project of Object.values(SUNSTONE_PROJECTS)) {
    assert.ok(project.cost > 0);
    assert.ok(project.days > 0);
    assert.ok(project.dailyCost >= 0);
    assert.ok(Object.keys(project.effects).length > 0);
  }
  assert.ok(
    Object.values(SUNSTONE_PROJECTS).reduce((sum, project) => sum + project.cost, 0)
      > document.initialSimulation.funds,
  );
});
