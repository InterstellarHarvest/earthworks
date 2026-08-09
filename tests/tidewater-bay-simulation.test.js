import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  TIDEWATER_PROJECTS,
  advanceTidewaterDay,
  canStartTidewaterProject,
  initialTidewaterBayState,
  startTidewaterProject,
  tidewaterGoals,
  tidewaterMetricTargets,
  tidewaterStructuralStateRequest,
} from "../src/tidewater-bay-simulation.js";
import { tidewaterEcologicalCell } from "../src/tidewater-bay-runtime-adapter.js";
import { resolveFutureAsset } from "../src/future-asset-resolver.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const document = JSON.parse(readFileSync(`${ROOT}assets/scenarios/contracts/tidewater-bay-authoring.json`, "utf8"));
const manifest = JSON.parse(readFileSync(`${ROOT}assets/data/structural-assets.json`, "utf8"));

const advanceToDay = (state, day) => {
  while (state.day < day && !state.flags.failed) advanceTidewaterDay(state);
};

const recoveryPlan = [
  "potable-reuse-upgrade",
  "pump-resilience",
  "storage-expansion",
  "living-shoreline",
  "wetland-restoration",
  "hazardous-remediation",
  "demand-management",
  "battery-microgrid",
  "wind-repower",
  "housing-water-retrofits",
];

test("Tidewater Bay unmanaged water, habitat, flood, and affordability pressures worsen", () => {
  const state = initialTidewaterBayState(document);
  const startingFunds = state.funds;
  advanceTidewaterDay(state);
  assert.equal(state.day, 1);
  assert.equal(state.funds, startingFunds + state.ledger.net);
  assert.ok(state.metrics.waterSecurity < document.initialSimulation.metrics.waterSecurity);
  assert.ok(state.metrics.waterQuality < document.initialSimulation.metrics.waterQuality);
  assert.ok(state.metrics.coastalHabitat < document.initialSimulation.metrics.coastalHabitat);
  assert.ok(state.metrics.floodReadiness < document.initialSimulation.metrics.floodReadiness);
  assert.ok(state.metrics.householdAffordability < document.initialSimulation.metrics.householdAffordability);

  const unmanaged = initialTidewaterBayState(document);
  advanceToDay(unmanaged, 365);
  assert.equal(unmanaged.flags.failed, true);
  assert.ok(unmanaged.day >= 220 && unmanaged.day <= 265);
});

test("water-food and critical-facility prerequisites are enforced", () => {
  const state = initialTidewaterBayState(document);
  assert.match(canStartTidewaterProject(state, "greenhouse-efficiency").reason, /requires/i);
  assert.match(canStartTidewaterProject(state, "critical-facility-resilience").reason, /requires/i);
  assert.equal(startTidewaterProject(state, "demand-management").ok, true);
  assert.equal(startTidewaterProject(state, "battery-microgrid").ok, true);
  assert.equal(startTidewaterProject(state, "grid-hardening").ok, true);
  advanceToDay(state, 32);
  assert.equal(canStartTidewaterProject(state, "greenhouse-efficiency").ok, true);
  assert.equal(canStartTidewaterProject(state, "critical-facility-resilience").ok, true);
});

test("a funded coastal water-security plan can complete Tidewater Bay", () => {
  const state = initialTidewaterBayState(document);
  for (const id of [
    "potable-reuse-upgrade",
    "pump-resilience",
    "storage-expansion",
    "living-shoreline",
    "wetland-restoration",
    "hazardous-remediation",
    "demand-management",
    "battery-microgrid",
    "wind-repower",
    "housing-water-retrofits",
  ]) {
    assert.equal(startTidewaterProject(state, id).ok, true, id);
  }
  for (let guard = 0; guard < 300 && !state.flags.completed && !state.flags.failed; guard += 1) {
    advanceTidewaterDay(state);
  }
  assert.equal(state.flags.failed, false);
  assert.equal(state.flags.completed, true);
  assert.ok(tidewaterGoals(state).every(goal => goal.met));
  assert.ok(state.funds > -1000000);
  assert.ok(recoveryPlan.reduce((sum, id) => sum + TIDEWATER_PROJECTS[id].cost, 0) < document.initialSimulation.funds);
  const longTerm = { day: 365, completedProjects: recoveryPlan };
  longTerm.metrics = tidewaterMetricTargets(longTerm);
  assert.ok(tidewaterGoals(longTerm).every(goal => goal.met));
});

test("Tidewater Bay ecological recovery spans water, shore, marsh, soil, field, and pavement", () => {
  const state = initialTidewaterBayState(document);
  assert.equal(tidewaterEcologicalCell(document, state, 1, 3).condition, "low-water");
  assert.equal(tidewaterEcologicalCell(document, state, 4, 3).condition, "eroded");
  assert.equal(tidewaterEcologicalCell(document, state, 5, 3).condition, "degraded");
  assert.equal(tidewaterEcologicalCell(document, state, 18, 6).condition, "contaminated");
  assert.equal(tidewaterEcologicalCell(document, state, 18, 12).condition, "drought");
  assert.equal(tidewaterEcologicalCell(document, state, 10, 6).condition, "flooded");
  state.completedProjects.push(
    "potable-reuse-upgrade",
    "living-shoreline",
    "wetland-restoration",
    "hazardous-remediation",
    "greenhouse-efficiency",
    "critical-facility-resilience",
  );
  state.metrics.waterSecurity = 80;
  state.metrics.waterQuality = 80;
  assert.equal(tidewaterEcologicalCell(document, state, 1, 3).condition, "clean");
  assert.equal(tidewaterEcologicalCell(document, state, 4, 3).condition, "living-shore-restored");
  assert.equal(tidewaterEcologicalCell(document, state, 5, 3).condition, "restored");
  assert.equal(tidewaterEcologicalCell(document, state, 18, 6).condition, "remediated");
  assert.equal(tidewaterEcologicalCell(document, state, 18, 12).condition, "growing");
  assert.equal(tidewaterEcologicalCell(document, state, 10, 6).condition, "permeable");
});

test("structural requests transition water, grid, community, and housing assets", () => {
  const state = initialTidewaterBayState(document);
  for (const object of document.objects) {
    const selection = resolveFutureAsset(
      manifest,
      object.assetFamily,
      tidewaterStructuralStateRequest(document, state, object),
    );
    assert.ok(selection.asset);
  }
  const reuse = document.objects.find(object => object.id === "bay-reuse-plant");
  assert.equal(
    resolveFutureAsset(manifest, reuse.assetFamily, tidewaterStructuralStateRequest(document, state, reuse)).state,
    "polluting-overflow",
  );
  state.completedProjects.push("potable-reuse-upgrade");
  assert.equal(
    resolveFutureAsset(manifest, reuse.assetFamily, tidewaterStructuralStateRequest(document, state, reuse)).state,
    "upgraded",
  );
  const cottage = document.objects.find(object => object.id === "fisher-cottage");
  state.completedProjects.push("housing-water-retrofits");
  assert.equal(
    resolveFutureAsset(manifest, cottage.assetFamily, tidewaterStructuralStateRequest(document, state, cottage)).state,
    "energy-retrofit",
  );
});

test("every Tidewater Bay project has positive cost, duration, and declared effects", () => {
  for (const project of Object.values(TIDEWATER_PROJECTS)) {
    assert.ok(project.cost > 0);
    assert.ok(project.days > 0);
    assert.ok(project.dailyCost >= 0);
    assert.ok(Object.keys(project.effects).length > 0);
  }
  assert.ok(
    Object.values(TIDEWATER_PROJECTS).reduce((sum, project) => sum + project.cost, 0)
      > document.initialSimulation.funds,
  );
});
