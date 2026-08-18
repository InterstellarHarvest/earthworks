import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  createScenarioAuthoringSession,
  exportScenarioDocument,
  forceScenarioAssetState,
  moveScenarioObject,
  paintScenarioRegion,
  paintScenarioTerrain,
  parseScenarioDocument,
  scenarioPlacementIssues,
  scenarioTerrainAt,
  setScenarioDevMode,
  setScenarioSimulationControls,
  validateScenarioDocument,
} from "../src/scenario-authoring.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SNAPSHOT = `${ROOT}assets/scenarios/contracts/riverbend-authoring.json`;
const riverbend = JSON.parse(readFileSync(SNAPSHOT, "utf8"));

test("Riverbend authoring snapshot faithfully captures the current map model", () => {
  assert.equal(riverbend.status, "authoring-snapshot-not-runtime");
  assert.deepEqual([riverbend.world.cols, riverbend.world.rows], [20, 20]);
  assert.equal(riverbend.terrain.length, 20);
  assert.ok(riverbend.terrain.every(row => row.length === 20));
  assert.equal(riverbend.objects.length, 12);
  assert.equal(riverbend.regions.length, 6);
  assert.deepEqual(validateScenarioDocument(riverbend), []);
  for (const object of riverbend.objects) {
    assert.deepEqual(scenarioPlacementIssues(riverbend, object), [], object.id);
  }
  for (const objectId of ["power-plant", "town-hall", "school", "homes-west"]) {
    assert.deepEqual(riverbend.objects.find(object => object.id === objectId).orientation, {
      mirrorX: true,
      mode: "road-facing",
      roadEdge: "east",
    });
  }
});

test("authoring mutations require an explicit dev-mode toggle", () => {
  const disabled = createScenarioAuthoringSession(riverbend);
  assert.equal(disabled.devMode, false);
  assert.throws(
    () => paintScenarioTerrain(disabled, [{ x: 0, y: 0 }], "soil"),
    /authoring is disabled/i,
  );
  const enabled = setScenarioDevMode(disabled, true);
  const painted = paintScenarioTerrain(enabled, [{ x: 0, y: 0 }], "soil");
  assert.equal(scenarioTerrainAt(painted.document, 0, 0), "soil");
  assert.equal(painted.revision, 1);
  assert.equal(scenarioTerrainAt(disabled.document, 0, 0), "grass");
});

test("object movement validates bounds, terrain, access, overlap, and clearance", () => {
  const session = setScenarioDevMode(createScenarioAuthoringSession(riverbend), true);
  assert.throws(
    () => moveScenarioObject(session, "town-hall", { x: 8, y: 2 }),
    /requires grass terrain/,
  );
  assert.throws(
    () => moveScenarioObject(session, "town-hall", { x: -1, y: 2 }),
    /extends beyond the map/,
  );
  const deliberatelyInvalid = moveScenarioObject(
    session,
    "town-hall",
    { x: 8, y: 2 },
    { allowInvalid: true },
  );
  assert.match(scenarioPlacementIssues(deliberatelyInvalid.document, "town-hall").join(" "), /requires grass terrain/);
});

test("region painting is deterministic and exclusive by default", () => {
  const session = setScenarioDevMode(createScenarioAuthoringSession(riverbend), true);
  const painted = paintScenarioRegion(session, "east-meadow", [{ x: 6, y: 15 }]);
  const east = painted.document.regions.find(region => region.id === "east-meadow");
  const wetland = painted.document.regions.find(region => region.id === "southbank-wetland");
  assert.ok(east.cells.some(cell => cell.x === 6 && cell.y === 15));
  assert.ok(!wetland.cells.some(cell => cell.x === 6 && cell.y === 15));
  const removed = paintScenarioRegion(painted, "east-meadow", [{ x: 6, y: 15 }], { mode: "remove" });
  assert.ok(!removed.document.regions.find(region => region.id === "east-meadow").cells.some(cell => cell.x === 6 && cell.y === 15));
});

test("state forcing and simulation controls remain authoring data", () => {
  let session = setScenarioDevMode(createScenarioAuthoringSession(riverbend), true);
  session = forceScenarioAssetState(session, "treatment", "upgraded");
  session = setScenarioSimulationControls(session, {
    speed: 3,
    funds: 99999999,
    metrics: { river: 100 },
    flags: { testedWater: true },
  });
  assert.equal(session.document.assetStateOverrides.treatment, "upgraded");
  assert.equal(session.document.initialSimulation.speed, 3);
  assert.equal(session.document.initialSimulation.metrics.river, 100);
  assert.equal(session.document.initialSimulation.metrics.air, riverbend.initialSimulation.metrics.air);
  session = forceScenarioAssetState(session, "treatment", null);
  assert.equal(session.document.assetStateOverrides.treatment, undefined);
  assert.throws(() => setScenarioSimulationControls(session, { arbitraryCode: true }), /Unsupported/);
});

test("scenario export is stable, validated, and round-trippable", () => {
  const first = exportScenarioDocument(riverbend);
  const second = exportScenarioDocument(parseScenarioDocument(first));
  assert.equal(first, second);
  const broken = structuredClone(riverbend);
  broken.terrain.pop();
  assert.throws(() => exportScenarioDocument(broken), /Terrain must contain 20 rows/);
});

test("scenario validation rejects malformed building orientation metadata", () => {
  const broken = structuredClone(riverbend);
  broken.objects[0].orientation = { mode: "automatic", roadEdge: "up", mirrorX: "yes" };
  assert.deepEqual(validateScenarioDocument(broken), [
    "power-plant orientation mode must be road-facing.",
    "power-plant orientation requires a north, east, south, or west roadEdge.",
    "power-plant orientation mirrorX must be boolean.",
  ]);
});
