import { configureCanvasFrame } from "./canvas-render-quality.js";
import { buildingSpriteFlipX } from "./building-orientation.js";
import {
  WORLD,
  BUILDINGS,
  LAND_REGIONS,
  MAIN_ROAD_ROW,
  RIVER_COLUMNS,
  TREE_PLACEMENTS,
  elementPlacementIssue,
  isRoadCell,
  regionAtTile,
  regionContains,
  terrainKind,
} from "./data.js";
import {
  isometricFootprint,
  isometricFootprintPlacement,
} from "./isometric-footprint.js";
import { buildingParticipatesInHitDetection, projectSiteForProject, projectSitePresentation } from "./project-sites.js";
import { projectComplete, projectActive } from "./simulation.js";
import {
  bridgeLeafSceneY,
  bridgeOpenness,
  scheduledTraffic,
  travelDirectionForVelocity,
} from "./traffic.js";
import {
  deterministicOverlayState,
  drawMotionOverlay,
  spriteMotionPlacement,
} from "./motion-overlays.js";
import {
  drawRiverbendEcologicalTile,
  productionAssetRuntime,
} from "./production-asset-runtime.js";

const colors = {
  // First colors match the approved v2 top-surface palette. They are painted
  // beneath exact raster diamonds so half-pixel joins cannot expose a bright
  // procedural grid while assets load or meet.
  grass: ["#769824", "#426f43", "#93c668"],
  water: ["#20638a", "#185c7d", "#70c5dc"],
  road: ["#4b4e53", "#343c3a", "#aab0a3"],
  farm: ["#6e431d", "#5f4327", "#ca9850"],
  wetland: ["#497a5d", "#285745", "#88a95f"],
  concrete: ["#b0a99a", "#565d58", "#bec0b2"],
  soil: ["#8a6945", "#5b4633", "#b68a56"],
};

const restoredWetlandColors = ["#4f8968", "#275947", "#8fc47b"];
const RIVERBEND_ROAD_FACING_MIRRORS = new Set([
  "power-plant",
  "town-hall",
  "school",
  "homes-west",
]);
const buildingCenter = id => {
  const building = BUILDINGS.find(candidate => candidate.id === id);
  return {
    x: building.x + (building.w || 1) / 2 - 0.5,
    y: building.y + (building.h || 1) / 2 - 0.5,
  };
};
const plantCenter = buildingCenter("power-plant");

export const iso = (x, y, z = 0) => ({
  x: Math.round(WORLD.originX + ((x - y) * WORLD.tileW) / 2),
  y: Math.round(WORLD.originY + ((x + y) * WORLD.tileH) / 2 - z),
});

const tilePoints = (x, y) => {
  const p = iso(x, y);
  return [
    { x: p.x, y: p.y - WORLD.tileH / 2 },
    { x: p.x + WORLD.tileW / 2, y: p.y },
    { x: p.x, y: p.y + WORLD.tileH / 2 },
    { x: p.x - WORLD.tileW / 2, y: p.y },
  ];
};

const screenToTile = (x, y) => {
  const horizontal = (x - WORLD.originX) / (WORLD.tileW / 2);
  const vertical = (y - WORLD.originY) / (WORLD.tileH / 2);
  const tileX = Math.round((horizontal + vertical) / 2);
  const tileY = Math.round((vertical - horizontal) / 2);
  return tileX >= 0 && tileY >= 0 && tileX < WORLD.cols && tileY < WORLD.rows ? { x: tileX, y: tileY } : null;
};

function polygon(ctx, points, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.moveTo(Math.round(points[0].x), Math.round(points[0].y));
  for (const point of points.slice(1)) ctx.lineTo(Math.round(point.x), Math.round(point.y));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function drawConstructionBarrier(ctx, x, baseline, scale, time) {
  const record = productionAssetRuntime.requestElementAsset(
    "construction-barriers",
    "baseline",
    { seed: `${x}:${baseline}` },
  );
  const runtimeScale = WORLD.tileW / 512;
  productionAssetRuntime.drawAsset(ctx, record, { x, y: baseline }, runtimeScale);
  if (record) {
    const placement = spriteMotionPlacement(
      record.canvas[0], record.canvas[1], x, baseline, runtimeScale,
    );
    drawMotionOverlay(ctx, "current/construction/warning-light", placement, time);
  }
}

function drawWorldBase(ctx) {
  const top = tilePoints(0, 0)[0];
  const right = tilePoints(WORLD.cols - 1, 0)[1];
  const bottom = tilePoints(WORLD.cols - 1, WORLD.rows - 1)[2];
  const left = tilePoints(0, WORLD.rows - 1)[3];
  polygon(ctx, [
    { x: top.x + 22, y: top.y + 45 },
    { x: right.x + 22, y: right.y + 45 },
    { x: bottom.x + 22, y: bottom.y + 45 },
    { x: left.x + 22, y: left.y + 45 },
  ], "rgba(12, 21, 18, .32)");
  polygon(ctx, [right, bottom, { x: bottom.x, y: bottom.y + 30 }, { x: right.x, y: right.y + 30 }], "#513c28", "#2b251d");
  polygon(ctx, [left, bottom, { x: bottom.x, y: bottom.y + 30 }, { x: left.x, y: left.y + 30 }], "#6f5231", "#2b251d");
}

function clipToWorldSurface(ctx) {
  const points = [
    tilePoints(0, 0)[0],
    tilePoints(WORLD.cols - 1, 0)[1],
    tilePoints(WORLD.cols - 1, WORLD.rows - 1)[2],
    tilePoints(0, WORLD.rows - 1)[3],
  ];
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
  ctx.closePath();
  ctx.clip();
}

function overlayColor(kind, x, y, state) {
  if (kind === "air") {
    const intensity = Math.max(0, 1 - Math.hypot(x - plantCenter.x, y - plantCenter.y) / 12) * (state.metrics.emissions / 100);
    return intensity < 0.08 ? null : `rgba(210, ${Math.round(110 + intensity * 38)}, 42, ${0.1 + intensity * 0.34})`;
  }
  if (kind === "water" && RIVER_COLUMNS.includes(x)) {
    const downstream = y > MAIN_ROAD_ROW;
    const intensity = downstream ? state.metrics.thermal / 90 : state.metrics.nutrients / 130;
    return downstream ? `rgba(225, 77, 45, ${0.12 + intensity * 0.4})` : `rgba(192, 169, 38, ${0.1 + intensity * 0.26})`;
  }
  return kind === "power" ? "rgba(15, 30, 31, .22)" : null;
}

function roadNeighbor(x, y) {
  return x >= 0 && y >= 0 && x < WORLD.cols && y < WORLD.rows && isRoadCell(x, y);
}

function drawRoadMarkings(ctx, x, y, center) {
  const links = [
    [x - 1, y, -WORLD.tileW / 4, -WORLD.tileH / 4],
    [x + 1, y, WORLD.tileW / 4, WORLD.tileH / 4],
    [x, y - 1, WORLD.tileW / 4, -WORLD.tileH / 4],
    [x, y + 1, -WORLD.tileW / 4, WORLD.tileH / 4],
  ].filter(([nx, ny]) => roadNeighbor(nx, ny));
  ctx.save();
  ctx.strokeStyle = "#f5c84b";
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 7]);
  ctx.lineDashOffset = -4;
  for (const [, , dx, dy] of links) {
    ctx.beginPath();
    ctx.moveTo(center.x, center.y);
    ctx.lineTo(center.x + dx, center.y + dy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBridge(ctx, x, y, points, center, openness) {
  if (openness <= 0.02) {
    polygon(ctx, points, "#5a625f", "#303937", 1.5);
    drawRoadMarkings(ctx, x, y, center);
  } else {
    drawOpenBridgeLeaf(ctx, bridgeLeaf(x, points, openness));
    return;
  }
  ctx.strokeStyle = "#d8c98b";
  ctx.lineWidth = 2;
  const upper = [{ x: points[0].x - 1, y: points[0].y + 2 }, { x: points[1].x - 1, y: points[1].y + 2 }];
  const lower = [{ x: points[3].x + 1, y: points[3].y - 2 }, { x: points[2].x + 1, y: points[2].y - 2 }];
  for (const rail of [upper, lower]) {
    ctx.beginPath();
    ctx.moveTo(rail[0].x, rail[0].y);
    ctx.lineTo(rail[1].x, rail[1].y);
    ctx.stroke();
  }
}

function bridgeLeaf(x, points, openness) {
  if (openness <= 0.02) return points;
  const lift = Math.round(openness * 38);
  return x === RIVER_COLUMNS[0]
    ? [points[0], { x: points[1].x - lift * 0.55, y: points[1].y - lift }, { x: points[2].x - lift * 0.55, y: points[2].y - lift }, points[3]]
    : [{ x: points[0].x + lift * 0.55, y: points[0].y - lift }, points[1], points[2], { x: points[3].x + lift * 0.55, y: points[3].y - lift }];
}

function drawOpenBridgeLeaf(ctx, leaf) {
  polygon(ctx, leaf, "#626b67", "#303937", 1.5);
  ctx.save();
  const nearCenter = {
    x: (leaf[0].x + leaf[3].x) / 2,
    y: (leaf[0].y + leaf[3].y) / 2,
  };
  const farCenter = {
    x: (leaf[1].x + leaf[2].x) / 2,
    y: (leaf[1].y + leaf[2].y) / 2,
  };
  ctx.strokeStyle = "#f5c84b";
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 7]);
  ctx.lineDashOffset = -4;
  ctx.beginPath();
  ctx.moveTo(nearCenter.x, nearCenter.y);
  ctx.lineTo(farCenter.x, farCenter.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "#d8c98b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leaf[0].x, leaf[0].y);
  ctx.lineTo(leaf[1].x, leaf[1].y);
  ctx.moveTo(leaf[3].x, leaf[3].y);
  ctx.lineTo(leaf[2].x, leaf[2].y);
  ctx.stroke();
  ctx.restore();
}

function drawBridgeForeground(ctx, x, y, openness) {
  const leaf = bridgeLeaf(x, tilePoints(x, y), openness);
  if (openness > 0.02) {
    // Both leaves re-enter the scene at their physical depth. This produces
    // truck -> far leaf -> channel boat -> near leaf while the bridge is open.
    drawOpenBridgeLeaf(ctx, leaf);
    return;
  }
  ctx.save();
  ctx.strokeStyle = "#d8c98b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leaf[3].x + 1, leaf[3].y - 2);
  ctx.lineTo(leaf[2].x + 1, leaf[2].y - 2);
  ctx.stroke();
  ctx.restore();
}

function drawTerrainMotion(ctx, x, y, kind, center, state, time) {
  const frameOffset = (x * 7 + y * 11) % 3;
  if (kind === "water" && !isRoadCell(x, y)) {
    const placement = spriteMotionPlacement(118, 79, center.x, center.y + 20, 0.5);
    if ((x + y * 2) % 3 === 0) {
      drawMotionOverlay(ctx, "elements/water/ripple", placement, time, {
        frameOffset,
        state: deterministicOverlayState("elements/water/ripple", x, y),
      });
    }
    if (x === RIVER_COLUMNS[0] && y % 4 === 1) {
      drawMotionOverlay(ctx, "elements/shore/wave-edge", placement, time, { frameOffset });
    }
    if (x === RIVER_COLUMNS[1] && y % 5 === 2) {
      drawMotionOverlay(ctx, "elements/water/foam", placement, time, {
        frameOffset,
        state: deterministicOverlayState("elements/water/foam", x, y),
      });
    }
    if (y >= 11 && state.metrics.river < 55 && (x + y) % 3 === 0) {
      drawMotionOverlay(ctx, "elements/water/debris", placement, time, {
        frameOffset,
        alpha: Math.min(1, (58 - state.metrics.river) / 20),
        state: deterministicOverlayState("elements/water/debris", x, y),
      });
    }
  }

  if (kind === "wetland" && projectComplete(state, "wetlandRestoration")) {
    const placement = spriteMotionPlacement(122, 110, center.x, center.y + 30, 0.5);
    for (const [id, maximum] of [
      ["elements/marsh/ripple", 3],
      ["elements/marsh/reeds", 4],
      ["elements/marsh/wildlife", 3],
    ]) {
      drawMotionOverlay(ctx, id, placement, time, {
        frameOffset,
        state: deterministicOverlayState(id, x, y, { randomCountMax: maximum }),
      });
    }
  }
}

function drawTerrainTile(ctx, x, y, kind, variant, overlay, state, time, ecologicalRenderer) {
  const points = tilePoints(x, y);
  const center = iso(x, y);
  const restoredWetland = kind === "wetland" && projectComplete(state, "wetlandRestoration");
  const palette = restoredWetland ? restoredWetlandColors : colors[kind];
  const ecologicalCoverage = ecologicalRenderer?.coverage || "all";
  const suppressFallbackMotion = ecologicalRenderer?.suppressFallbackMotion === true;
  const ecologicalEligible = ecologicalCoverage === "all"
    || kind === "water"
    || kind === "wetland";
  const drawEcologicalTile = ecologicalRenderer?.drawTile || drawRiverbendEcologicalTile;
  // Candidate surfaces may overdraw this by a few antialias-free pixels, but
  // any fallback showing through must belong to the same material. A grass
  // underlay made roads and water look partially grass-covered at tile edges.
  if (ecologicalEligible) polygon(ctx, points, palette[0]);
  const ecologicalDrawn = ecologicalEligible
    && drawEcologicalTile(ctx, x, y, state, center, time);

  if (!ecologicalDrawn) {
    polygon(ctx, points, palette[0], palette[1]);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.closePath();
    ctx.clip();

    if (kind === "water") {
      ctx.fillStyle = palette[2];
      ctx.fillRect(center.x - 18 + variant * 3, center.y - 6, 13, 2);
      ctx.fillStyle = "#164f70";
      ctx.fillRect(center.x + 2 - variant, center.y + 5, 12, 2);
    } else if (kind === "farm") {
      ctx.strokeStyle = variant % 2 ? "#c49247" : "#704b28";
      ctx.lineWidth = 2;
      for (let row = -18; row <= 18; row += 8) {
        ctx.beginPath();
        ctx.moveTo(center.x - 24, center.y + row / 2 - 4);
        ctx.lineTo(center.x + 24, center.y + row / 2 + 8);
        ctx.stroke();
      }
    } else if (kind === "concrete") {
      ctx.strokeStyle = "rgba(50, 60, 57, .28)";
      ctx.beginPath();
      ctx.moveTo(center.x, center.y - 14);
      ctx.lineTo(center.x, center.y + 14);
      ctx.moveTo(center.x - 28, center.y);
      ctx.lineTo(center.x + 28, center.y);
      ctx.stroke();
    } else if (kind === "wetland") {
      if (restoredWetland) {
        if (variant % 3 !== 1) {
          ctx.fillStyle = variant % 2 ? "#2c7890" : "#326f82";
          ctx.fillRect(center.x - 17, center.y - 3, 31, 8);
          ctx.fillStyle = "#afc85f";
          ctx.fillRect(center.x + 6, center.y + 1, 4, 2);
        }
      } else {
        ctx.fillStyle = variant % 2 ? "#7fa45e" : "#345f4a";
        ctx.fillRect(center.x - 9, center.y + 2, 18, 3);
      }
    } else if (variant === 1) {
      ctx.fillStyle = palette[2];
      ctx.fillRect(center.x - 10, center.y - 2, 4, 2);
      ctx.fillRect(center.x + 9, center.y + 3, 3, 2);
    }
    ctx.restore();
  }

  const ecologicalOwnsDetails = ecologicalDrawn && ecologicalCoverage === "all";
  if (!ecologicalOwnsDetails && !suppressFallbackMotion) {
    drawTerrainMotion(ctx, x, y, kind, center, state, time);
  }
  if (kind === "road" && !ecologicalDrawn) drawRoadMarkings(ctx, x, y, center);
  if (kind === "water" && isRoadCell(x, y)) drawBridge(ctx, x, y, points, center, bridgeOpenness(time));

  const tint = overlayColor(overlay, x, y, state);
  if (tint) polygon(ctx, points, tint);
}

function fallbackBuilding(ctx, x, y, width = 64, height = 54) {
  ctx.fillStyle = "#3b4540";
  ctx.fillRect(Math.round(x - width / 2), Math.round(y - height), width, height);
  ctx.fillStyle = "#c6b177";
  ctx.fillRect(Math.round(x - width / 2 + 6), Math.round(y - height + 7), width - 12, 8);
}

function drawRiverbendBuildingAsset(ctx, record, targetAnchor, scale, building) {
  const flipX = buildingSpriteFlipX(building)
    || RIVERBEND_ROAD_FACING_MIRRORS.has(building.id);
  if (!flipX) return productionAssetRuntime.drawAsset(ctx, record, targetAnchor, scale);
  // Apply the mirror in this revisioned renderer rather than relying on the
  // runtime helper's optional argument. Firefox and VS Code webviews can retain
  // an older nested runtime module after refreshing an iframe; this transform
  // remains anchor-preserving even in that mixed-cache state.
  ctx.save();
  ctx.translate(Math.round(targetAnchor.x), 0);
  ctx.scale(-1, 1);
  ctx.translate(-Math.round(targetAnchor.x), 0);
  const drawn = productionAssetRuntime.drawAsset(ctx, record, targetAnchor, scale);
  ctx.restore();
  return drawn;
}

function drawConstruction(ctx, building, time) {
  const placement = riverbendBuildingPlacement(building);
  polygon(ctx, placement.footprint, "#ad8549", "#3b423b");
  drawConstructionBarrier(ctx, placement.anchorX, placement.baseline, 0.62, time);
  const record = productionAssetRuntime.requestElementAsset("municipal-truck", "dump", {
    direction: "south",
    seed: building.id,
  });
  productionAssetRuntime.drawAsset(ctx, record, {
    x: placement.anchorX + 24,
    y: placement.baseline - 12 + Math.sin(time / 450) * 2,
  }, WORLD.tileW / 512);
}

export const riverbendBuildingFootprint = building =>
  isometricFootprint(iso, building, WORLD);

export const riverbendBuildingPlacement = building =>
  isometricFootprintPlacement(iso, building, WORLD);

function drawBuilding(ctx, building, state, time) {
  const placement = riverbendBuildingPlacement(building);
  const { anchorX: x, baseline } = placement;
  if (building.kind === "powerPlant") {
    const plantState = state.plantMode === "offline"
      ? "offline"
      : projectComplete(state, "scrubber") ? "active-retrofit" : "polluting";
    const record = productionAssetRuntime.requestFutureAsset("coal-steam-plant", {
      requestedState: plantState,
      seed: building.id,
    });
    if (!drawRiverbendBuildingAsset(ctx, record, { x, y: baseline }, WORLD.tileW / 512, building)) {
      fallbackBuilding(ctx, x, baseline, 120, 90);
    }
    if (projectActive(state, "scrubber") || projectActive(state, "cooling")) {
      drawConstructionBarrier(ctx, x + 15, baseline + 6, 0.65, time);
    }
    return;
  }

  if (building.kind === "solarSite") {
    const presentation = projectSitePresentation(state, "solarFarm");
    if (presentation.showConstructionEquipment) drawConstruction(ctx, building, time);
    else if (presentation.showCompletedAsset) {
      const record = productionAssetRuntime.requestFutureAsset("solar-facility", {
        requestedState: "storage-upgraded",
        seed: building.id,
      });
      if (!drawRiverbendBuildingAsset(ctx, record, { x, y: baseline }, WORLD.tileW / 512, building)) {
        fallbackBuilding(ctx, x, baseline);
      }
    }
    return;
  }

  if (building.kind === "wetlandSite") {
    const presentation = projectSitePresentation(state, "wetlandRestoration");
    if (presentation.showConstructionEquipment) drawConstruction(ctx, building, time);
    return;
  }

  const familyByKind = {
    townHall: "town-hall",
    farmstead: "farmstead",
    market: "public-market",
    school: "school",
    homes: "residential",
    waterfront: "waterfront-mill",
    substation: "substation",
    treatment: "waterworks",
  };
  const family = familyByKind[building.kind];
  const requestedState = building.kind === "farmstead" && projectComplete(state, "precisionFarm")
    ? "precision-upgraded"
    : building.kind === "waterfront" && state.metrics.river < 55
      ? "degraded"
      : building.kind === "waterfront" && state.metrics.river >= 70
        ? "restored"
        : building.kind === "treatment" && projectComplete(state, "cooling")
          ? "upgraded"
          : "baseline";
  const record = family && productionAssetRuntime.requestFutureAsset(family, {
    requestedState,
    seed: building.id,
  });
  if (!record || !drawRiverbendBuildingAsset(ctx, record, { x, y: baseline }, WORLD.tileW / 512, building)) {
    fallbackBuilding(ctx, x, baseline);
  }
}

function drawPowerLines(ctx) {
  const plant = buildingCenter("power-plant");
  const substation = buildingCenter("substation");
  const townHall = buildingCenter("town-hall");
  const points = [
    iso(plant.x, plant.y, 24),
    iso(substation.x, substation.y, 28),
    iso((RIVER_COLUMNS[0] + RIVER_COLUMNS[1]) / 2, MAIN_ROAD_ROW, 18),
    iso(townHall.x, townHall.y, 18),
  ];
  ctx.strokeStyle = "rgba(255, 220, 75, .9)";
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

export function movingItems(time) {
  const farm = (time / 9200) % 1;
  const traffic = scheduledTraffic(time);
  return [
    {
      x: traffic.truckX,
      y: MAIN_ROAD_ROW - 0.07,
      family: "municipal-truck",
      state: "utility",
      direction: travelDirectionForVelocity(traffic.velocities.truck, "east"),
      seed: "riverbend-utility-truck",
    },
    {
      x: 16.07,
      y: traffic.carY,
      family: "passenger-car",
      state: "baseline",
      direction: travelDirectionForVelocity(traffic.velocities.car, "south"),
      seed: "riverbend-passenger-car",
    },
    {
      x: 1.2 + farm * 5.8,
      y: 5.4,
      family: "tractor",
      state: "baseline",
      direction: "east",
      seed: "riverbend-tractor",
    },
    {
      x: (RIVER_COLUMNS[0] + RIVER_COLUMNS[1]) / 2 + 0.05,
      y: traffic.boatY,
      family: "river-boat",
      state: "recreational",
      direction: travelDirectionForVelocity(traffic.velocities.boat, "south"),
      seed: "riverbend-river-boat",
      motion: "ferry",
    },
  ];
}

function pointInFootprint(building, x, y) {
  for (let dx = 0; dx < (building.w || 1); dx += 1) {
    for (let dy = 0; dy < (building.h || 1); dy += 1) {
      const center = iso(building.x + dx, building.y + dy);
      if (Math.abs(x - center.x) / (WORLD.tileW / 2) + Math.abs(y - center.y) / (WORLD.tileH / 2) <= 1) return true;
    }
  }
  return false;
}

function pointHitsSprite(building, x, y, state, time = 0) {
  return pointInFootprint(building, x, y);
}

function drawSelection(ctx, building, state, time, hover = false) {
  const color = hover ? "#eef7d2" : "#ffd45d";
  const alpha = hover ? 0.72 : 0.84 + Math.sin(time / 240) * 0.12;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.globalAlpha = alpha;
  for (let dx = 0; dx < (building.w || 1); dx += 1) {
    for (let dy = 0; dy < (building.h || 1); dy += 1) polygon(ctx, tilePoints(building.x + dx, building.y + dy), "transparent", color, 3);
  }
  ctx.restore();
}

function drawProgress(ctx, state) {
  const durations = { scrubber: 45, cooling: 60, precisionFarm: 30, solarFarm: 75, wetlandRestoration: 55 };
  const targets = { scrubber: "power-plant", cooling: "power-plant", precisionFarm: "north-farm", solarFarm: "solar-site", wetlandRestoration: "wetland-site" };
  for (const project of state.activeProjects) {
    const site = projectSiteForProject(project.kind);
    const region = site ? LAND_REGIONS.find(item => item.id === site.regionId) : null;
    const building = region ? null : BUILDINGS.find((item) => item.id === targets[project.kind]);
    const position = region ? regionPosition(region) : buildingPosition(building);
    const value = 1 - project.remaining / durations[project.kind];
    ctx.fillStyle = "#17231f";
    ctx.fillRect(position.x - 38, position.y - 73, 76, 12);
    ctx.fillStyle = "#f0c34e";
    ctx.fillRect(position.x - 35, position.y - 70, Math.round(70 * value), 6);
    ctx.strokeStyle = "#f7ebbd";
    ctx.strokeRect(position.x - 38, position.y - 73, 76, 12);
  }
}

export function buildingPosition(building) {
  const width = building.w || 1;
  const height = building.h || 1;
  const p = iso(building.x + (width - 1) / 2, building.y + (height - 1) / 2);
  const lift = building.kind === "powerPlant"
    ? 150
    : building.kind === "market"
      ? 130
      : building.kind === "solarSite" || building.kind === "wetlandSite"
        ? 75
        : 100;
  return { x: p.x + (building.kind === "treatment" ? 14 : 0), y: p.y - Math.min(112, lift * 0.58) };
}

export function pickBuilding(x, y, state, time = 0) {
  return [...BUILDINGS]
    .sort((a, b) => b.x + b.y - (a.x + a.y))
    .filter(building => buildingParticipatesInHitDetection(building, state))
    .find(building => pointHitsSprite(building, x, y, state, time)) || null;
}

export function pickRegion(x, y) {
  const tile = screenToTile(x, y);
  return tile ? regionAtTile(tile.x, tile.y) : null;
}

export function regionPosition(region) {
  const total = region.cells.reduce((sum, cell) => {
    const point = iso(cell.x, cell.y);
    return { x: sum.x + point.x, y: sum.y + point.y };
  }, { x: 0, y: 0 });
  return { x: total.x / region.cells.length, y: total.y / region.cells.length };
}

function drawRegionHighlight(ctx, region, selected = false) {
  const fill = selected ? "rgba(255, 211, 82, .23)" : "rgba(234, 247, 205, .16)";
  const stroke = selected ? "#ffd45d" : "#e5f3c9";
  for (const cell of region.cells) polygon(ctx, tilePoints(cell.x, cell.y), fill);

  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = selected ? 4 : 3;
  ctx.lineJoin = "round";
  ctx.globalAlpha = selected ? 0.94 : 0.78;
  const edge = (a, b) => {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };
  for (const cell of region.cells) {
    const points = tilePoints(cell.x, cell.y);
    if (!regionContains(region, cell.x, cell.y - 1)) edge(points[0], points[1]);
    if (!regionContains(region, cell.x + 1, cell.y)) edge(points[1], points[2]);
    if (!regionContains(region, cell.x, cell.y + 1)) edge(points[2], points[3]);
    if (!regionContains(region, cell.x - 1, cell.y)) edge(points[3], points[0]);
  }
  ctx.restore();
}

function drawBackdrop(ctx, time, transparent = false) {
  if (!transparent) {
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD.height);
    sky.addColorStop(0, "#75b9c4");
    sky.addColorStop(0.48, "#cde1bd");
    sky.addColorStop(1, "#8dab75");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  }

  ctx.fillStyle = "rgba(255, 250, 222, .38)";
  for (let i = 0; i < 5; i += 1) {
    const x = (i * 287 + time / 120) % (WORLD.width + 220) - 110;
    const y = 24 + (i % 5) * 58;
    const cloud = [
      { x: x - 42, y: y + 6 }, { x: x - 22, y: y - 5 }, { x: x + 2, y: y - 11 },
      { x: x + 27, y: y - 3 }, { x: x + 48, y: y + 8 }, { x: x + 32, y: y + 14 },
      { x: x - 31, y: y + 14 },
    ];
    polygon(ctx, cloud, "rgba(255, 250, 222, .38)");
  }
}

export function render(ctx, state, ui, time, options = {}) {
  configureCanvasFrame(ctx);
  ctx.clearRect(0, 0, WORLD.width, WORLD.height);
  drawBackdrop(ctx, time, options.transparentBackdrop === true);
  drawWorldBase(ctx);

  const tiles = [];
  for (let y = 0; y < WORLD.rows; y += 1) {
    for (let x = 0; x < WORLD.cols; x += 1) {
      tiles.push({ x, y, kind: terrainKind(x, y), variant: (x * 7 + y * 13) % 4 });
    }
  }
  tiles.sort((a, b) => a.x + a.y - (b.x + b.y));
  for (const item of tiles) {
    drawTerrainTile(
      ctx,
      item.x,
      item.y,
      item.kind,
      item.variant,
      ui.overlay,
      state,
      time,
      options.ecologicalRenderer,
    );
  }
  for (const item of tiles) {
    if (item.kind !== "road") continue;
    const center = iso(item.x, item.y);
    drawRiverbendEcologicalTile(ctx, item.x, item.y, state, center, time, { topOnly: true });
    const tint = overlayColor(ui.overlay, item.x, item.y, state);
    if (tint) polygon(ctx, tilePoints(item.x, item.y), tint);
  }

  const hoveredRegion = LAND_REGIONS.find(region => region.id === ui.hoverRegion);
  const selectedRegion = LAND_REGIONS.find(region => region.id === ui.selectedRegion);
  const targetSite = projectSiteForProject(ui.buildTarget);
  const targetRegion = targetSite ? LAND_REGIONS.find(region => region.id === targetSite.regionId) : null;
  if (hoveredRegion && hoveredRegion !== selectedRegion && hoveredRegion !== targetRegion) drawRegionHighlight(ctx, hoveredRegion);
  if (targetRegion && targetRegion !== selectedRegion) drawRegionHighlight(ctx, targetRegion, true);
  if (selectedRegion) drawRegionHighlight(ctx, selectedRegion, true);

  const items = TREE_PLACEMENTS
    .filter(tree => !elementPlacementIssue(tree))
    .map(tree => ({
    x: tree.x,
    y: tree.y,
    draw: () => {
      const record = productionAssetRuntime.requestElementAsset(
        tree.sprite === "conifer" ? "conifer-tree" : "deciduous-tree",
        "grown",
        { seed: tree.id },
      );
      const point = iso(tree.x, tree.y);
      productionAssetRuntime.drawAsset(
        ctx,
        record,
        { x: point.x, y: point.y + WORLD.tileH / 2 },
        WORLD.tileW / 512,
      );
    },
  }));
  for (const building of BUILDINGS) {
    items.push({
      x: building.x + (building.w || 1) - 1,
      y: building.y + (building.h || 1) - 1,
      draw: () => drawBuilding(ctx, building, state, time),
    });
  }
  for (const mover of movingItems(time)) {
    items.push({
      x: mover.x,
      y: mover.y,
      draw: () => {
        ctx.save();
        clipToWorldSurface(ctx);
        const p = iso(mover.x, mover.y, 3);
        const baseline = p.y + 8;
        const record = productionAssetRuntime.requestElementAsset(mover.family, mover.state, {
          direction: mover.direction,
          seed: mover.seed,
        });
        const scale = WORLD.tileW / 512;
        const motionPlacement = record && spriteMotionPlacement(
          record.canvas[0], record.canvas[1], p.x, baseline, scale, record.flipX,
        );
        if (mover.motion === "ferry" && motionPlacement) {
          drawMotionOverlay(ctx, "elements/boat/wake", motionPlacement, time, { flip: record.flipX });
        }
        productionAssetRuntime.drawAsset(ctx, record, { x: p.x, y: baseline }, scale);
        if (mover.motion === "ferry" && motionPlacement) {
          drawMotionOverlay(ctx, "elements/boat/exhaust", motionPlacement, time, { flip: record.flipX });
        }
        ctx.restore();
      },
    });
  }
  for (const x of RIVER_COLUMNS) {
    items.push({
      x,
      y: bridgeLeafSceneY(x, MAIN_ROAD_ROW, RIVER_COLUMNS),
      draw: () => drawBridgeForeground(ctx, x, MAIN_ROAD_ROW, bridgeOpenness(time)),
    });
  }
  items.sort((a, b) => a.x + a.y - (b.x + b.y));
  for (const item of items) item.draw();

  if (ui.overlay === "power") drawPowerLines(ctx);
  drawProgress(ctx, state);

  const hover = BUILDINGS.find((building) => building.id === ui.hover);
  const selected = BUILDINGS.find((building) => building.id === ui.selected);
  if (hover && hover !== selected) drawSelection(ctx, hover, state, time, true);
  if (selected) drawSelection(ctx, selected, state, time);

  if (ui.overlay !== "none") {
    ctx.fillStyle = "rgba(24, 38, 34, .9)";
    ctx.fillRect(34, 112, 230, 42);
    ctx.strokeStyle = "#e8dcae";
    ctx.strokeRect(34, 112, 230, 42);
    ctx.fillStyle = "#f5e9bd";
    ctx.font = "700 16px Trebuchet MS, sans-serif";
    ctx.textBaseline = "middle";
    const label = ui.overlay === "air" ? "AIR QUALITY" : ui.overlay === "water" ? "WATER IMPACT" : "POWER NETWORK";
    ctx.fillText(label, 50, 133);
  }
}
