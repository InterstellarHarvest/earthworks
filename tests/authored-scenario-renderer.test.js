import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  authoredIso,
  authoredObjectAt,
  authoredObjectFootprint,
  authoredObjectPlacement,
  drawNativeBuildingSprite,
  preloadAuthoredScenarioAssets,
  renderAuthoredScenario,
} from "../src/authored-scenario-renderer.js";
import { initialHarborLoopState } from "../src/harbor-loop-simulation.js";
import {
  harborEcologicalCell,
  harborLoopRuntimeAdapter,
} from "../src/harbor-loop-runtime-adapter.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const document = JSON.parse(readFileSync(`${ROOT}assets/scenarios/contracts/harbor-loop-authoring.json`, "utf8"));
const state = initialHarborLoopState(document);

test("authored isometric coordinates honor scenario geometry", () => {
  assert.deepEqual(authoredIso(document, 0, 0), { x: 720, y: 112 });
  assert.deepEqual(authoredIso(document, 1, 0), { x: 748, y: 128 });
  assert.deepEqual(authoredIso(document, 0, 1), { x: 692, y: 128 });
});

test("authored object placement and front-to-back hit testing follow rendered geometry", () => {
  const object = document.objects[0];
  const placement = authoredObjectPlacement(document, object);
  assert.ok(placement.width > 0);
  assert.ok(placement.height > 0);
  assert.deepEqual(
    placement.footprintBottom,
    authoredIso(document, object.x + object.w - 1, object.y + object.h - 1),
  );
  assert.equal(
    placement.baseline,
    placement.footprintBottom.y + document.world.tileH / 2,
  );
  const footprint = authoredObjectFootprint(document, object);
  assert.equal(footprint.length, 4);
  assert.equal(footprint[2].y, placement.baseline);
  assert.equal((footprint[1].x + footprint[3].x) / 2, placement.center.x);
  assert.equal(
    authoredObjectAt(
      { ...document, objects: [object] },
      placement.center.x,
      placement.baseline - placement.height / 2,
      [object],
      { placementForObject: () => placement },
    )?.id,
    object.id,
  );
  assert.equal(
    authoredObjectAt(
      { ...document, objects: [object] },
      placement.anchorX,
      placement.top + placement.height / 2,
      [object],
      { placementForObject: () => placement },
    )?.id,
    object.id,
  );
  const isolated = {
    ...document,
    objects: [{ id: "isolated", x: 0, y: 0, w: 2, h: 2 }],
  };
  const isolatedFootprint = authoredObjectFootprint(isolated, isolated.objects[0]);
  const isolatedCenter = {
    x: isolatedFootprint.reduce((total, point) => total + point.x, 0) / 4,
    y: isolatedFootprint.reduce((total, point) => total + point.y, 0) / 4,
  };
  assert.equal(
    authoredObjectAt(isolated, isolatedCenter.x, isolatedCenter.y)?.id,
    "isolated",
  );
  assert.equal(authoredObjectAt(document, 0, 0), null);
});

test("approved building sprites render natively without corrective clipping or scaling", () => {
  const calls = [];
  const context = {
    drawImage: (...args) => calls.push(["drawImage", ...args]),
    set imageSmoothingEnabled(value) {
      calls.push(["imageSmoothingEnabled", value]);
    },
  };
  const object = document.objects[0];
  const placement = authoredObjectPlacement(document, object, 224, 224);
  drawNativeBuildingSprite(context, { naturalWidth: 224, naturalHeight: 224 }, placement);
  assert.equal(placement.scale, 1);
  assert.deepEqual(calls, [
    ["imageSmoothingEnabled", false],
    ["drawImage", { naturalWidth: 224, naturalHeight: 224 }, placement.left, placement.top],
  ]);
});

test("Harbor ecology follows canal and project state", () => {
  assert.deepEqual(harborEcologicalCell(document, state, 9, 3), { family: "river", condition: "polluted" });
  assert.deepEqual(harborEcologicalCell(document, state, 7, 16), { family: "wetland", condition: "degraded" });
  assert.deepEqual(harborEcologicalCell(document, state, 5, 4), { family: "field", condition: "growing" });
  assert.deepEqual(harborEcologicalCell(document, state, 5, 16), { family: "soil", condition: "contaminated" });
  const recovered = structuredClone(state);
  recovered.metrics.canalHealth = 78;
  recovered.completedProjects.push("wetland-restoration", "landfill-transition");
  assert.equal(harborEcologicalCell(document, recovered, 9, 3).condition, "clean");
  assert.equal(harborEcologicalCell(document, recovered, 7, 16).condition, "restored");
  assert.equal(harborEcologicalCell(document, recovered, 5, 16).condition, "remediated");
});

test("generic authored renderer traverses the complete map and object set", () => {
  let tileSelections = 0;
  let objectRequests = 0;
  const runtime = {
    requestTerrainAsset: () => {
      tileSelections += 1;
      return {};
    },
    drawTerrainAsset: () => false,
    requestFutureAsset: (familyId, request) => {
      objectRequests += 1;
      return { image: null, state: request.requestedState || "baseline", familyId };
    },
  };
  const gradient = { addColorStop: () => {} };
  const context = {
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    closePath: () => {},
    fill: () => {},
    stroke: () => {},
    save: () => {},
    restore: () => {},
    setLineDash: () => {},
    clearRect: () => {},
    fillRect: () => {},
    strokeRect: () => {},
    fillText: () => {},
    createLinearGradient: () => gradient,
  };
  renderAuthoredScenario(context, document, state, runtime, 0, harborLoopRuntimeAdapter);
  assert.ok(tileSelections > 0);
  assert.equal(objectRequests, document.objects.length);
});

test("authored renderer draws approved terrain and suppresses fallback road markings", () => {
  const roadDocument = {
    ...document,
    world: { ...document.world, cols: 1, rows: 1 },
    terrain: [["road"]],
    objects: [],
  };
  let terrainDraws = 0;
  let lineDashCalls = 0;
  const runtime = {
    requestTerrainAsset: () => ({ family: "road" }),
    drawTerrainAsset: () => {
      terrainDraws += 1;
      return true;
    },
  };
  const gradient = { addColorStop: () => {} };
  const context = {
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    closePath: () => {},
    fill: () => {},
    stroke: () => {},
    save: () => {},
    restore: () => {},
    setLineDash: () => { lineDashCalls += 1; },
    clearRect: () => {},
    fillRect: () => {},
    strokeRect: () => {},
    fillText: () => {},
    createLinearGradient: () => gradient,
  };
  renderAuthoredScenario(context, roadDocument, state, runtime, 4321, {
    ...harborLoopRuntimeAdapter,
    ecologicalCell: () => ({ family: "road", condition: "baseline" }),
  });
  assert.equal(terrainDraws, 1);
  assert.equal(lineDashCalls, 0);
});

test("authored scenario preloader requests ecological and structural assets", async () => {
  let ecologicalRequests = 0;
  let buildingRequests = 0;
  let settled = 0;
  const runtime = {
    registry: { load: async source => source },
    requestTerrainAsset: () => {
      ecologicalRequests += 1;
      return { source: "terrain" };
    },
    requestFutureAsset: objectFamily => {
      buildingRequests += 1;
      return { source: objectFamily };
    },
    settle: async () => {
      settled += 1;
    },
  };
  await preloadAuthoredScenarioAssets(document, state, runtime, harborLoopRuntimeAdapter);
  assert.ok(ecologicalRequests > 0);
  assert.equal(buildingRequests, document.objects.length);
  assert.equal(settled, 1);
});

test("authored scenario preloader preserves procedural fallback when a sprite fails", async () => {
  let loads = 0;
  const runtime = {
    registry: {
      load: async source => {
        loads += 1;
        if (loads === 1) throw new Error(`Missing ${source}`);
        return source;
      },
    },
    requestTerrainAsset: () => null,
    requestFutureAsset: objectFamily => ({ source: objectFamily }),
    settle: async () => {},
  };
  await assert.doesNotReject(
    preloadAuthoredScenarioAssets(document, state, runtime, harborLoopRuntimeAdapter),
  );
  assert.equal(loads, document.objects.length);
});
