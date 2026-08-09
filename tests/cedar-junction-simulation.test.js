import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  CEDAR_PROJECTS,
  advanceCedarDay,
  canStartCedarProject,
  cedarGoals,
  cedarMetricTargets,
  cedarStructuralStateRequest,
  initialCedarJunctionState,
  startCedarProject,
} from "../src/cedar-junction-simulation.js";
import { cedarEcologicalCell } from "../src/cedar-junction-runtime-adapter.js";
import { resolveFutureAsset } from "../src/future-asset-resolver.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const document = JSON.parse(readFileSync(`${ROOT}assets/scenarios/contracts/cedar-junction-authoring.json`, "utf8"));
const manifest = JSON.parse(readFileSync(`${ROOT}assets/data/structural-assets.json`, "utf8"));

const advanceToDay = (state, day) => {
  while (state.day < day && !state.flags.failed) advanceCedarDay(state);
};

const recoveryPlan = [
  "rapid-bus-corridor",
  "frequent-service",
  "safe-streets",
  "protected-bike-network",
  "battery-microgrid",
  "wind-repower",
  "housing-retrofit",
  "main-street-recovery",
  "parking-reform",
];

test("Cedar Junction unmanaged emissions, congestion, safety, and affordability worsen", () => {
  const state = initialCedarJunctionState(document);
  const startingFunds = state.funds;
  advanceCedarDay(state);
  assert.equal(state.day, 1);
  assert.equal(state.funds, startingFunds + state.ledger.net);
  assert.ok(state.metrics.transportEmissions > document.initialSimulation.metrics.transportEmissions);
  assert.ok(state.metrics.congestion > document.initialSimulation.metrics.congestion);
  assert.ok(state.metrics.roadSafety < document.initialSimulation.metrics.roadSafety);
  assert.ok(state.metrics.housingAffordability < document.initialSimulation.metrics.housingAffordability);

  const unmanaged = initialCedarJunctionState(document);
  advanceToDay(unmanaged, 365);
  assert.equal(unmanaged.flags.failed, true);
  assert.ok(unmanaged.day >= 250 && unmanaged.day <= 300);
});

test("sequenced infrastructure prerequisites are enforced", () => {
  const state = initialCedarJunctionState(document);
  assert.match(canStartCedarProject(state, "frequent-service").reason, /requires/i);
  assert.match(canStartCedarProject(state, "fleet-electrification").reason, /requires/i);
  assert.equal(startCedarProject(state, "rapid-bus-corridor").ok, true);
  assert.equal(startCedarProject(state, "battery-microgrid").ok, true);
  assert.equal(startCedarProject(state, "grid-modernization").ok, true);
  advanceToDay(state, 40);
  assert.equal(canStartCedarProject(state, "frequent-service").ok, true);
  assert.equal(canStartCedarProject(state, "fleet-electrification").ok, true);
  assert.equal(canStartCedarProject(state, "transit-oriented-housing").ok, true);
});

test("a funded multimodal recovery plan can complete Cedar Junction", () => {
  const state = initialCedarJunctionState(document);
  for (const id of [
    "rapid-bus-corridor",
    "safe-streets",
    "battery-microgrid",
    "wind-repower",
    "housing-retrofit",
    "main-street-recovery",
    "parking-reform",
  ]) {
    assert.equal(startCedarProject(state, id).ok, true, id);
  }
  advanceToDay(state, 40);
  for (const id of ["frequent-service", "protected-bike-network"]) {
    assert.equal(startCedarProject(state, id).ok, true, id);
  }
  for (let guard = 0; guard < 300 && !state.flags.completed && !state.flags.failed; guard += 1) {
    advanceCedarDay(state);
  }
  assert.equal(state.flags.failed, false);
  assert.equal(state.flags.completed, true);
  assert.ok(cedarGoals(state).every(goal => goal.met));
  assert.ok(state.funds > -1000000);
  assert.ok(recoveryPlan.reduce((sum, id) => sum + CEDAR_PROJECTS[id].cost, 0) < document.initialSimulation.funds);
  const longTerm = { day: 365, completedProjects: recoveryPlan };
  longTerm.metrics = cedarMetricTargets(longTerm);
  assert.ok(cedarGoals(longTerm).every(goal => goal.met));
});

test("Cedar Junction pavement progresses from cracked to repaired to permeable", () => {
  const state = initialCedarJunctionState(document);
  assert.equal(cedarEcologicalCell(document, state, 8, 6).condition, "cracked");
  state.completedProjects.push("safe-streets");
  assert.equal(cedarEcologicalCell(document, state, 8, 6).condition, "repaired");
  state.completedProjects.push("protected-bike-network");
  assert.equal(cedarEcologicalCell(document, state, 8, 6).condition, "permeable");
  assert.equal(cedarEcologicalCell(document, state, 0, 0), null);
});

test("structural requests transition mobility, grid, housing, and shops through manifest states", () => {
  const state = initialCedarJunctionState(document);
  for (const object of document.objects) {
    const selection = resolveFutureAsset(
      manifest,
      object.assetFamily,
      cedarStructuralStateRequest(document, state, object),
    );
    assert.ok(selection.asset);
  }
  const hub = document.objects.find(object => object.id === "central-mobility-hub");
  assert.equal(
    resolveFutureAsset(manifest, hub.assetFamily, cedarStructuralStateRequest(document, state, hub)).state,
    "damaged",
  );
  state.completedProjects.push("rapid-bus-corridor");
  assert.equal(
    resolveFutureAsset(manifest, hub.assetFamily, cedarStructuralStateRequest(document, state, hub)).state,
    "clean-mobility-upgraded",
  );
  const housing = document.objects.find(object => object.id === "station-highrise");
  state.completedProjects.push("housing-retrofit");
  assert.equal(
    resolveFutureAsset(manifest, housing.assetFamily, cedarStructuralStateRequest(document, state, housing)).state,
    "energy-retrofit",
  );
});

test("every Cedar Junction project has positive cost, duration, and declared effects", () => {
  for (const project of Object.values(CEDAR_PROJECTS)) {
    assert.ok(project.cost > 0);
    assert.ok(project.days > 0);
    assert.ok(project.dailyCost >= 0);
    assert.ok(Object.keys(project.effects).length > 0);
  }
  assert.ok(
    Object.values(CEDAR_PROJECTS).reduce((sum, project) => sum + project.cost, 0)
      > document.initialSimulation.funds,
  );
});
