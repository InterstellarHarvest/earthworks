import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  FUTURE_OPERATIONAL_OVERLAY_RULES,
  futureOperationalOverlayRequests,
} from "../src/future-operational-overlays.js";
import {
  APPROVED_FUTURE_MOTION_OVERLAY_IDS,
  PROTOTYPE_MOTION_OVERLAY_IDS,
  RUNTIME_MOTION_OVERLAY_IDS,
} from "../src/motion-overlays.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const defaults = JSON.parse(readFileSync(
  `${ROOT}assets/data/motion-overlay-defaults.json`,
  "utf8",
));

test("runtime rules exactly match approved future overlay ids and production defaults", () => {
  const ruleIds = Object.values(FUTURE_OPERATIONAL_OVERLAY_RULES)
    .flat()
    .map(candidate => candidate.id)
    .sort();
  assert.deepEqual(ruleIds, [...APPROVED_FUTURE_MOTION_OVERLAY_IDS].sort());
  assert.deepEqual(PROTOTYPE_MOTION_OVERLAY_IDS, []);
  assert.ok(APPROVED_FUTURE_MOTION_OVERLAY_IDS.every(id => RUNTIME_MOTION_OVERLAY_IDS.includes(id)));
  assert.ok(ruleIds.every(id => defaults[id]), "every operational rule needs production defaults");
});

test("operational requests are gated by the resolved structural state", () => {
  assert.deepEqual(
    futureOperationalOverlayRequests({ familyId: "wind-turbine", state: "baseline" }).map(layer => layer.id),
    ["renewable-grid/wind-turbine/rotor"],
  );
  assert.deepEqual(
    futureOperationalOverlayRequests({ familyId: "stormwater-pump-station", state: "baseline" }).map(layer => layer.id),
    ["water-waste/stormwater-pump-station/pump-rotation"],
  );
  assert.deepEqual(
    futureOperationalOverlayRequests({ familyId: "battery-storage", state: "baseline" }).map(layer => layer.id),
    ["renewable-grid/battery-storage/charge-indicators"],
  );
  assert.deepEqual(
    futureOperationalOverlayRequests({ familyId: "wind-turbine", state: "offline" }),
    [],
  );
  assert.deepEqual(
    futureOperationalOverlayRequests({ familyId: "hydro-powerhouse", state: "baseline" }).map(layer => layer.id),
    [
      "renewable-grid/hydro-powerhouse/gate-water",
      "renewable-grid/hydro-powerhouse/spill",
    ],
  );
  assert.deepEqual(
    futureOperationalOverlayRequests({ familyId: "hydro-powerhouse", state: "fish-passage-upgraded" }).map(layer => layer.id),
    ["renewable-grid/hydro-powerhouse/gate-water"],
  );
  assert.deepEqual(
    futureOperationalOverlayRequests({ familyId: "battery-storage", state: "fault" }).map(layer => layer.id),
    ["renewable-grid/battery-storage/fault-status"],
  );
  assert.deepEqual(futureOperationalOverlayRequests(null), []);
});

test("only approved runtime overlay ids can enter a scenario draw plan", () => {
  const approved = new Set(APPROVED_FUTURE_MOTION_OVERLAY_IDS);
  for (const rules of Object.values(FUTURE_OPERATIONAL_OVERLAY_RULES)) {
    for (const candidate of rules) assert.equal(approved.has(candidate.id), true, candidate.id);
  }
});
