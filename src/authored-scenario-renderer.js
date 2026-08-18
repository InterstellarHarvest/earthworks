import { futureOperationalOverlayRequests } from "./future-operational-overlays.js";
import { buildingSpriteFlipX } from "./building-orientation.js";
import {
  configureCanvasFrame,
  configureCanvasImageSmoothing,
} from "./canvas-render-quality.js";
import {
  isometricFootprint,
  isometricFootprintPlacement,
} from "./isometric-footprint.js";
import { drawMotionOverlay, spriteMotionPlacement } from "./motion-overlays.js";
import { roadTopologyForTerrain } from "./road-topology.js";

const colors = {
  grass: ["#719d55", "#3d6740", "#9bc36d"],
  forest: ["#476b3b", "#29452f", "#719754"],
  shore: ["#b49d5b", "#66533a", "#d5c178"],
  pavement: ["#737c78", "#424b47", "#aab0aa"],
  field: ["#9c713a", "#674727", "#c89a50"],
  farm: ["#9c713a", "#674727", "#c89a50"],
  road: ["#68706c", "#343d39", "#d6b84f"],
  concrete: ["#92958c", "#555e58", "#b7bab0"],
  soil: ["#8e6945", "#594331", "#b88a5a"],
  wetland: ["#4d7f61", "#285744", "#78a86b"],
  water: ["#2a82a9", "#185773", "#6bbbd0"],
};

const polygon = (context, points, fill, stroke, width = 1) => {
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) context.lineTo(point.x, point.y);
  context.closePath();
  context.fillStyle = fill;
  context.fill();
  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = width;
    context.stroke();
  }
};

export function authoredIso(document, x, y, z = 0) {
  const { tileW, tileH, originX, originY } = document.world;
  return {
    x: Math.round(originX + (x - y) * tileW / 2),
    y: Math.round(originY + (x + y) * tileH / 2 - z),
  };
}

export function authoredObjectPlacement(
  document,
  object,
  nativeWidth = 224,
  nativeHeight = 224,
) {
  const footprintPlacement = isometricFootprintPlacement(
    (x, y) => authoredIso(document, x, y),
    object,
    document.world,
  );
  const { center, footprintBottom, anchorX, baseline } = footprintPlacement;
  const scale = 1;
  const width = nativeWidth;
  const height = nativeHeight;
  return {
    center,
    footprintBottom,
    anchorX,
    scale,
    baseline,
    width,
    height,
    left: Math.round(anchorX - width / 2),
    top: Math.round(baseline - height),
  };
}

export function authoredRuntimeAssetPlacement(document, object, record) {
  const placement = isometricFootprintPlacement(
    (x, y) => authoredIso(document, x, y),
    object,
    document.world,
  );
  const scale = document.world.tileW / 512;
  const width = record.canvas[0] * scale;
  const height = record.canvas[1] * scale;
  return {
    ...placement,
    scale,
    width,
    height,
    left: Math.round(placement.anchorX - record.anchor[0] * scale),
    top: Math.round(placement.baseline - record.anchor[1] * scale),
  };
}

export const authoredObjectFootprint = (document, object) =>
  isometricFootprint((x, y) => authoredIso(document, x, y), object, document.world);

const objectDepth = object =>
  object.x + (object.w || 1) + object.y + (object.h || 1);

function pointInPolygon(points, x, y) {
  let inside = false;
  for (let current = 0, previous = points.length - 1; current < points.length; previous = current++) {
    const a = points[current];
    const b = points[previous];
    if (
      (a.y > y) !== (b.y > y)
      && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x
    ) inside = !inside;
  }
  return inside;
}

export function authoredObjectAt(
  document,
  canvasX,
  canvasY,
  objects = document.objects,
  options = {},
) {
  const frontToBack = [...objects].sort((a, b) => objectDepth(b) - objectDepth(a));
  const spriteHit = frontToBack.find(object => {
    const placement = options.placementForObject?.(object)
      || authoredObjectPlacement(document, object);
    const insetX = placement.width * 0.12;
    const insetTop = placement.height * 0.12;
    return canvasX >= placement.left + insetX
      && canvasX <= placement.left + placement.width - insetX
      && canvasY >= placement.top + insetTop
      && canvasY <= placement.baseline;
  });
  if (spriteHit) return spriteHit;
  return frontToBack.find(object =>
    pointInPolygon(authoredObjectFootprint(document, object), canvasX, canvasY)) || null;
}

function tilePoints(document, x, y) {
  const center = authoredIso(document, x, y);
  return [
    { x: center.x, y: center.y - document.world.tileH / 2 },
    { x: center.x + document.world.tileW / 2, y: center.y },
    { x: center.x, y: center.y + document.world.tileH / 2 },
    { x: center.x - document.world.tileW / 2, y: center.y },
  ];
}

function drawWorldBase(context, document) {
  const top = tilePoints(document, 0, 0)[0];
  const right = tilePoints(document, document.world.cols - 1, 0)[1];
  const bottom = tilePoints(document, document.world.cols - 1, document.world.rows - 1)[2];
  const left = tilePoints(document, 0, document.world.rows - 1)[3];
  polygon(context, [
    { x: top.x + 22, y: top.y + 45 },
    { x: right.x + 22, y: right.y + 45 },
    { x: bottom.x + 22, y: bottom.y + 45 },
    { x: left.x + 22, y: left.y + 45 },
  ], "rgba(12,21,18,.32)");
  polygon(context, [
    right,
    bottom,
    { x: bottom.x, y: bottom.y + 30 },
    { x: right.x, y: right.y + 30 },
  ], "#513c28", "#2b251d");
  polygon(context, [
    left,
    bottom,
    { x: bottom.x, y: bottom.y + 30 },
    { x: left.x, y: left.y + 30 },
  ], "#6f5231", "#2b251d");
}

const objectOccupiesCell = (document, x, y) => document.objects.some(object =>
  x >= object.x
  && y >= object.y
  && x < object.x + (object.w || 1)
  && y < object.y + (object.h || 1));

const defaultAdapter = {
  ecologicalCell: () => null,
  structuralStateRequest: (document, state, object) => ({
    requestedState: document.assetStateOverrides?.[object.id] || "baseline",
  }),
  operationalOverlays: (document, state, object, record) =>
    futureOperationalOverlayRequests(record),
  hudSummary: () => "Authored scenario",
};

const runtimeAdapter = adapter => ({ ...defaultAdapter, ...(adapter || {}) });

const ecologicalGeometryVariant = (document, ecological, x, y) => {
  if (ecological.geometryVariantId) return ecological.geometryVariantId;
  if (ecological.family !== "road") return undefined;
  return roadTopologyForTerrain(document.terrain, x, y, {
    // Existing authored contracts contain a few pre-rule access spurs and
    // shoreline approaches. Render them as through roads, never as endcaps.
    continueThroughLegacyEndpoint: true,
  });
};

const WATER_TERRAIN = new Set(["water", "river"]);
const SHORE_ROTATION_BY_WATER_EDGE = Object.freeze({ e: 0, s: 1, w: 2, n: 3 });

export function authoredShoreQuarterTurns(document, x, y) {
  const directions = [
    ["n", 0, -1],
    ["e", 1, 0],
    ["s", 0, 1],
    ["w", -1, 0],
  ];
  const waterEdges = directions.filter(([, dx, dy]) =>
    WATER_TERRAIN.has(document.terrain[y + dy]?.[x + dx]));
  if (!waterEdges.length) return 0;
  return SHORE_ROTATION_BY_WATER_EDGE[waterEdges[0][0]];
}

const ecologicalQuarterTurns = (document, ecological, x, y) =>
  ecological.family === "shore" ? authoredShoreQuarterTurns(document, x, y) : 0;

function drawRoadMarkings(context, document, x, y, center) {
  const road = (cellX, cellY) =>
    cellX >= 0 && cellY >= 0 && cellX < document.world.cols && cellY < document.world.rows
      && document.terrain[cellY][cellX] === "road";
  const links = [
    [x - 1, y, -document.world.tileW / 4, -document.world.tileH / 4],
    [x + 1, y, document.world.tileW / 4, document.world.tileH / 4],
    [x, y - 1, document.world.tileW / 4, -document.world.tileH / 4],
    [x, y + 1, -document.world.tileW / 4, document.world.tileH / 4],
  ].filter(([cellX, cellY]) => road(cellX, cellY));
  context.save();
  context.strokeStyle = colors.road[2];
  context.lineWidth = 2;
  context.setLineDash([6, 6]);
  for (const [, , dx, dy] of links) {
    context.beginPath();
    context.moveTo(center.x, center.y);
    context.lineTo(center.x + dx, center.y + dy);
    context.stroke();
  }
  context.restore();
}

function drawTerrain(context, document, state, runtime, adapter, x, y, time) {
  const terrain = document.terrain[y][x];
  const palette = colors[terrain] || colors.grass;
  const points = tilePoints(document, x, y);
  const center = authoredIso(document, x, y);
  const ecological = adapter.ecologicalCell(document, state, x, y);
  let ecologicalDrawn = false;
  if (ecological) {
    polygon(context, points, palette[0], null);
    const record = runtime.requestTerrainAsset(ecological.family, ecological.condition, {
      seed: `${document.id}:${x}:${y}`,
      geometryVariantId: ecologicalGeometryVariant(document, ecological, x, y),
    });
    ecologicalDrawn = runtime.drawTerrainAsset(context, record, center, document.world, {
      quarterTurns: ecologicalQuarterTurns(document, ecological, x, y),
    });
  }
  if (!ecologicalDrawn) {
    polygon(context, points, palette[0], palette[1]);
    if (terrain === "water") {
      context.fillStyle = palette[2];
      context.fillRect(center.x - 12 + (x + y) % 5, center.y - 3, 16, 2);
    } else if (terrain === "field") {
      context.strokeStyle = palette[2];
      context.lineWidth = 1;
      for (let row = -10; row <= 10; row += 6) {
        context.beginPath();
        context.moveTo(center.x - 19, center.y + row / 2 - 3);
        context.lineTo(center.x + 19, center.y + row / 2 + 6);
        context.stroke();
      }
    }
  }
  if (terrain === "road" && !ecologicalDrawn) drawRoadMarkings(context, document, x, y, center);
}

function redrawRoadTop(context, document, state, runtime, adapter, x, y) {
  const ecological = adapter.ecologicalCell(document, state, x, y);
  if (ecological?.family !== "road") return false;
  const record = runtime.requestTerrainAsset(ecological.family, ecological.condition, {
    seed: `${document.id}:${x}:${y}`,
    geometryVariantId: ecologicalGeometryVariant(document, ecological, x, y),
  });
  return runtime.drawTerrainAsset(context, record, authoredIso(document, x, y), document.world, {
    topOnly: true,
  });
}

function drawBuildingFallback(context, document, object, center, selectedState) {
  const width = Math.max(26, (object.w || 1) * document.world.tileW * 0.72);
  const height = 32 + (object.h || 1) * 10;
  context.fillStyle = "#26352f";
  context.fillRect(center.x - width / 2, center.y - height, width, height);
  context.fillStyle = selectedState.includes("damaged") || selectedState.includes("overflow") ? "#b76446" : "#d5bd70";
  context.fillRect(center.x - width / 2 + 5, center.y - height + 6, width - 10, 6);
}

function drawObjectSelection(context, document, object) {
  context.save();
  context.strokeStyle = "#ffe36e";
  context.fillStyle = "rgba(255,227,110,.14)";
  context.lineWidth = 3;
  context.setLineDash([8, 4]);
  polygon(
    context,
    authoredObjectFootprint(document, object),
    context.fillStyle,
    context.strokeStyle,
    context.lineWidth,
  );
  context.restore();
}

export function drawNativeBuildingSprite(context, image, placement) {
  configureCanvasImageSmoothing(context);
  context.drawImage(image, placement.left, placement.top);
}

function drawAuthoredBuilding(context, document, state, runtime, adapter, object, time) {
  const request = adapter.structuralStateRequest(document, state, object);
  const record = runtime.requestFutureAsset(object.assetFamily, request);
  const placement = record?.anchor
    ? authoredRuntimeAssetPlacement(document, object, record)
    : authoredObjectPlacement(document, object);
  const nativeWidth = record?.canvas?.[0] || 224;
  const nativeHeight = record?.canvas?.[1] || 224;
  const { anchorX, center, scale, baseline } = placement;
  const flipX = Boolean(record.flipX || buildingSpriteFlipX(object));
  if (record.image) {
    runtime.drawAsset(context, record, { x: anchorX, y: baseline }, scale, {
      flipX: buildingSpriteFlipX(object),
    });
  } else {
    drawBuildingFallback(context, document, object, center, record.state);
  }
  const motionPlacement = spriteMotionPlacement(nativeWidth, nativeHeight, anchorX, baseline, scale, flipX);
  let operationalOverlaysDrawn = 0;
  for (const overlay of adapter.operationalOverlays(document, state, object, record)) {
    if (drawMotionOverlay(context, overlay.id, motionPlacement, time, {
      ...overlay,
      flip: flipX,
    })) operationalOverlaysDrawn += 1;
  }
  if (adapter.selectedObjectId === object.id) drawObjectSelection(context, document, object);
  return operationalOverlaysDrawn;
}

export async function preloadAuthoredScenarioAssets(document, state, runtime, adapterOptions = {}) {
  const adapter = runtimeAdapter(adapterOptions);
  const terrainLoads = [];
  for (let y = 0; y < document.world.rows; y += 1) {
    for (let x = 0; x < document.world.cols; x += 1) {
      const ecological = adapter.ecologicalCell(document, state, x, y);
      if (!ecological) continue;
      const record = runtime.requestTerrainAsset(ecological.family, ecological.condition, {
        seed: `${document.id}:${x}:${y}`,
        geometryVariantId: ecologicalGeometryVariant(document, ecological, x, y),
      });
      if (record?.source) terrainLoads.push(runtime.registry.load(record.source));
    }
  }
  const buildingLoads = document.objects.map(object => {
    const request = adapter.structuralStateRequest(document, state, object);
    const record = runtime.requestFutureAsset(object.assetFamily, request);
    return record.source ? runtime.registry.load(record.source) : Promise.resolve(null);
  });
  await Promise.all([
    runtime.settle(),
    Promise.allSettled(terrainLoads),
    Promise.allSettled(buildingLoads),
  ]);
  return runtime;
}

export function renderAuthoredScenario(context, document, state, runtime, time = 0, adapterOptions = {}) {
  const adapter = runtimeAdapter(adapterOptions);
  configureCanvasFrame(context);
  context.clearRect(0, 0, document.world.width, document.world.height);
  if (!adapterOptions.transparentBackdrop) {
    const sky = context.createLinearGradient(0, 0, 0, document.world.height);
    sky.addColorStop(0, "#79bdc7");
    sky.addColorStop(0.55, "#cde2bd");
    sky.addColorStop(1, "#91ad7d");
    context.fillStyle = sky;
    context.fillRect(0, 0, document.world.width, document.world.height);
  }
  drawWorldBase(context, document);

  const tiles = [];
  for (let y = 0; y < document.world.rows; y += 1) {
    for (let x = 0; x < document.world.cols; x += 1) tiles.push({ x, y });
  }
  tiles.sort((a, b) => a.x + a.y - (b.x + b.y) || a.y - b.y);
  for (const tile of tiles) drawTerrain(context, document, state, runtime, adapter, tile.x, tile.y, time);
  // Terrain sprites retain their approved 3D sidewalls. Repainting road tops
  // after the terrain depth pass prevents an adjacent tile's sidewall from
  // covering a connected NW–SE road edge, while the logical diamond clip
  // preserves the original canvas, anchor, and outer map sidewalls.
  for (const tile of tiles) redrawRoadTop(context, document, state, runtime, adapter, tile.x, tile.y);

  const objects = [...document.objects].sort((a, b) => objectDepth(a) - objectDepth(b));
  let operationalOverlaysDrawn = 0;
  for (const object of objects) {
    operationalOverlaysDrawn += drawAuthoredBuilding(context, document, state, runtime, adapter, object, time);
  }

  context.fillStyle = "rgba(18,31,26,.82)";
  context.fillRect(24, 22, 330, 48);
  context.strokeStyle = "#f0df9c";
  context.strokeRect(24, 22, 330, 48);
  context.fillStyle = "#fff0b8";
  context.font = "700 16px Arial, sans-serif";
  context.fillText(document.name.toUpperCase(), 40, 43);
  context.fillStyle = "#c7d5ca";
  context.font = "12px Arial, sans-serif";
  context.fillText(`Day ${state.day + 1} · ${adapter.hudSummary(state)}`, 40, 61);
  return {
    objectsDrawn: objects.length,
    operationalOverlaysDrawn,
  };
}
