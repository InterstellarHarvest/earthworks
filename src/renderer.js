import { WORLD, BUILDINGS, LAND_REGIONS, isRoadCell, regionAtTile, regionContains, terrainKind } from "./data.js";
import { projectComplete, projectActive } from "./simulation.js";

const ASSET_ROOT = "./assets/sprites";
const spriteSources = {
  "power-dirty": `${ASSET_ROOT}/buildings/power-dirty.png`,
  "power-clean": `${ASSET_ROOT}/buildings/power-clean.png`,
  "power-dirty-frame-1": `${ASSET_ROOT}/buildings/power-dirty-frame-1.png`,
  "power-dirty-frame-2": `${ASSET_ROOT}/buildings/power-dirty-frame-2.png`,
  "power-dirty-frame-3": `${ASSET_ROOT}/buildings/power-dirty-frame-3.png`,
  "power-clean-frame-1": `${ASSET_ROOT}/buildings/power-clean-frame-1.png`,
  "power-clean-frame-2": `${ASSET_ROOT}/buildings/power-clean-frame-2.png`,
  "power-clean-frame-3": `${ASSET_ROOT}/buildings/power-clean-frame-3.png`,
  "town-hall": `${ASSET_ROOT}/buildings/town-hall.png`,
  "town-hall-frame-1": `${ASSET_ROOT}/buildings/town-hall-frame-1.png`,
  "town-hall-frame-2": `${ASSET_ROOT}/buildings/town-hall-frame-2.png`,
  "town-hall-frame-3": `${ASSET_ROOT}/buildings/town-hall-frame-3.png`,
  farmstead: `${ASSET_ROOT}/buildings/farmstead.png`,
  "farmstead-frame-1": `${ASSET_ROOT}/buildings/farmstead-frame-1.png`,
  "farmstead-frame-2": `${ASSET_ROOT}/buildings/farmstead-frame-2.png`,
  "farmstead-frame-3": `${ASSET_ROOT}/buildings/farmstead-frame-3.png`,
  market: `${ASSET_ROOT}/buildings/market.png`,
  "market-frame-1": `${ASSET_ROOT}/buildings/market-frame-1.png`,
  "market-frame-2": `${ASSET_ROOT}/buildings/market-frame-2.png`,
  "market-frame-3": `${ASSET_ROOT}/buildings/market-frame-3.png`,
  school: `${ASSET_ROOT}/buildings/school.png`,
  homes: `${ASSET_ROOT}/buildings/homes.png`,
  waterworks: `${ASSET_ROOT}/buildings/waterworks.png`,
  substation: `${ASSET_ROOT}/buildings/substation.png`,
  "substation-frame-1": `${ASSET_ROOT}/buildings/substation-frame-1.png`,
  "substation-frame-2": `${ASSET_ROOT}/buildings/substation-frame-2.png`,
  "substation-frame-3": `${ASSET_ROOT}/buildings/substation-frame-3.png`,
  "solar-farm": `${ASSET_ROOT}/buildings/solar-farm.png`,
  wetland: `${ASSET_ROOT}/buildings/wetland.png`,
  "wetland-frame-1": `${ASSET_ROOT}/buildings/wetland-frame-1.png`,
  "wetland-frame-2": `${ASSET_ROOT}/buildings/wetland-frame-2.png`,
  "wetland-frame-3": `${ASSET_ROOT}/buildings/wetland-frame-3.png`,
  waterfront: `${ASSET_ROOT}/buildings/waterfront.png`,
  "waterfront-frame-1": `${ASSET_ROOT}/buildings/waterfront-frame-1.png`,
  "waterfront-frame-2": `${ASSET_ROOT}/buildings/waterfront-frame-2.png`,
  "waterfront-frame-3": `${ASSET_ROOT}/buildings/waterfront-frame-3.png`,
  "waterworks-frame-1": `${ASSET_ROOT}/buildings/waterworks-frame-1.png`,
  "waterworks-frame-2": `${ASSET_ROOT}/buildings/waterworks-frame-2.png`,
  "waterworks-frame-3": `${ASSET_ROOT}/buildings/waterworks-frame-3.png`,
  "solar-frame-1": `${ASSET_ROOT}/buildings/solar-frame-1.png`,
  "solar-frame-2": `${ASSET_ROOT}/buildings/solar-frame-2.png`,
  "solar-frame-3": `${ASSET_ROOT}/buildings/solar-frame-3.png`,
  grass: `${ASSET_ROOT}/props/grass.png`,
  farm: `${ASSET_ROOT}/props/farm.png`,
  road: `${ASSET_ROOT}/props/road.png`,
  concrete: `${ASSET_ROOT}/props/concrete.png`,
  soil: `${ASSET_ROOT}/props/soil.png`,
  marsh: `${ASSET_ROOT}/props/marsh.png`,
  deciduous: `${ASSET_ROOT}/props/tree-deciduous.png`,
  conifer: `${ASSET_ROOT}/props/tree-conifer.png`,
  truck: `${ASSET_ROOT}/props/truck.png`,
  car: `${ASSET_ROOT}/props/car.png`,
  tractor: `${ASSET_ROOT}/props/tractor.png`,
  boat: `${ASSET_ROOT}/props/boat.png`,
  barriers: `${ASSET_ROOT}/props/barriers.png`,
  smoke: `${ASSET_ROOT}/props/smoke.png`,
};

const sprites = Object.fromEntries(
  Object.entries(spriteSources).map(([key, source]) => {
    const image = new Image();
    image.src = source;
    return [key, image];
  }),
);
const alphaMasks = new Map();
const outlineSprites = new Map();

const colors = {
  grass: ["#6fa454", "#426f43", "#93c668"],
  water: ["#237ea7", "#185c7d", "#70c5dc"],
  road: ["#5f6663", "#343c3a", "#aab0a3"],
  farm: ["#93662f", "#5f4327", "#ca9850"],
  wetland: ["#497a5d", "#285745", "#88a95f"],
  concrete: ["#858980", "#565d58", "#bec0b2"],
  soil: ["#8a6945", "#5b4633", "#b68a56"],
};

const buildingArt = {
  townHall: { key: "town-hall", scale: 1.04, lift: 3 },
  farmstead: { key: "farmstead", scale: 1.02, lift: 1 },
  market: { key: "market", scale: 0.84, lift: 2 },
  school: { key: "school", scale: 0.93, lift: 2 },
  homes: { key: "homes", scale: 0.9, lift: 1 },
  treatment: { key: "waterworks", scale: 0.9, lift: 1 },
  substation: { key: "substation", scale: 0.85, lift: 0 },
  waterfront: { key: "waterfront-frame-1", scale: 0.9, lift: 2 },
};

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

function drawImage(ctx, key, x, baseline, scale = 1, alpha = 1, flip = false) {
  const image = sprites[key];
  if (!image?.complete || !image.naturalWidth) return false;
  const width = Math.round(image.naturalWidth * scale);
  const height = Math.round(image.naturalHeight * scale);
  ctx.save();
  ctx.globalAlpha = alpha;
  if (flip) {
    ctx.translate(Math.round(x), 0);
    ctx.scale(-1, 1);
    ctx.drawImage(image, Math.round(-width / 2), Math.round(baseline - height), width, height);
  } else {
    ctx.drawImage(image, Math.round(x - width / 2), Math.round(baseline - height), width, height);
  }
  ctx.restore();
  return true;
}

function drawWorldBase(ctx) {
  const top = tilePoints(0, 0)[0];
  const right = tilePoints(WORLD.cols - 1, 0)[1];
  const bottom = tilePoints(WORLD.cols - 1, WORLD.rows - 1)[2];
  const left = tilePoints(0, WORLD.rows - 1)[3];
  polygon(
    ctx,
    [
      { x: top.x + 22, y: top.y + 45 },
      { x: right.x + 22, y: right.y + 45 },
      { x: bottom.x + 22, y: bottom.y + 45 },
      { x: left.x + 22, y: left.y + 45 },
    ],
    "rgba(12, 21, 18, .32)",
  );
  polygon(ctx, [right, bottom, { x: bottom.x, y: bottom.y + 30 }, { x: right.x, y: right.y + 30 }], "#513c28", "#2b251d");
  polygon(ctx, [left, bottom, { x: bottom.x, y: bottom.y + 30 }, { x: left.x, y: left.y + 30 }], "#6f5231", "#2b251d");
}

function overlayColor(kind, x, y, state) {
  if (kind === "air") {
    const intensity = Math.max(0, 1 - Math.hypot(x - 10.5, y - 11.5) / 12) * (state.metrics.emissions / 100);
    return intensity < 0.08 ? null : `rgba(210, ${Math.round(110 + intensity * 38)}, 42, ${0.1 + intensity * 0.34})`;
  }
  if (kind === "water" && (x === 8 || x === 9)) {
    const downstream = y >= 11;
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

function drawBridge(ctx, x, y, points, center) {
  polygon(ctx, points, "#5a625f", "#303937", 1.5);
  drawRoadMarkings(ctx, x, y, center);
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

function drawTerrainTile(ctx, x, y, kind, variant, overlay, state, time) {
  const points = tilePoints(x, y);
  const center = iso(x, y);
  const palette = colors[kind];
  polygon(ctx, points, palette[0], palette[1]);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
  ctx.closePath();
  ctx.clip();

  if (kind === "water") {
    const phase = Math.floor(time / 260 + y * 2) % 7;
    ctx.fillStyle = phase < 4 ? palette[2] : "#3ea1c2";
    ctx.fillRect(center.x - 22 + phase * 3, center.y - 6, 13, 2);
    ctx.fillStyle = "#164f70";
    ctx.fillRect(center.x + 4 - phase, center.y + 5, 12, 2);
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
    ctx.fillStyle = variant % 2 ? "#7fa45e" : "#345f4a";
    ctx.fillRect(center.x - 14, center.y + 2, 3, 8);
    ctx.fillRect(center.x + 10, center.y - 5, 3, 9);
  } else if (variant === 1) {
    ctx.fillStyle = palette[2];
    ctx.fillRect(center.x - 10, center.y - 2, 4, 2);
    ctx.fillRect(center.x + 9, center.y + 3, 3, 2);
  }
  ctx.restore();

  if (kind === "road") drawRoadMarkings(ctx, x, y, center);
  if (kind === "water" && isRoadCell(x, y)) drawBridge(ctx, x, y, points, center);

  const tint = overlayColor(overlay, x, y, state);
  if (tint) polygon(ctx, points, tint);
}

function fallbackBuilding(ctx, x, y, width = 64, height = 54) {
  ctx.fillStyle = "#3b4540";
  ctx.fillRect(Math.round(x - width / 2), Math.round(y - height), width, height);
  ctx.fillStyle = "#c6b177";
  ctx.fillRect(Math.round(x - width / 2 + 6), Math.round(y - height + 7), width - 12, 8);
}

function drawConstruction(ctx, building, state, time, key) {
  const p = iso(building.x + ((building.w || 1) - 1) / 2, building.y + ((building.h || 1) - 1) / 2);
  const active = projectActive(state, key);
  ctx.fillStyle = active ? "#9a7142" : "#725c43";
  polygon(ctx, [
    { x: p.x, y: p.y - 24 },
    { x: p.x + 54, y: p.y },
    { x: p.x, y: p.y + 24 },
    { x: p.x - 54, y: p.y },
  ], active ? "#ad8549" : "#766248", "#3b423b");
  drawImage(ctx, "barriers", p.x, p.y + 14, 0.62);
  if (active) {
    drawImage(ctx, "truck", p.x + 24, p.y + 2 + Math.sin(time / 450) * 2, 0.46);
  }
}

const animationFrame = (time, seconds = 0.72) => Math.floor(time / (seconds * 1000)) % 3 + 1;

function buildingSprite(building, state, time = 0) {
  if (building.kind === "powerPlant") {
    const stateName = projectComplete(state, "scrubber") && projectComplete(state, "cooling") ? "clean" : "dirty";
    return { key: `power-${stateName}-frame-${animationFrame(time + 180, 0.82)}`, scale: 1.01, lift: 12 };
  }
  if (building.kind === "townHall") return { key: `town-hall-frame-${animationFrame(time + 420, 1.16)}`, scale: 0.91, lift: 3 };
  if (building.kind === "farmstead") return { key: `farmstead-frame-${animationFrame(time + 760, 1.02)}`, scale: 0.93, lift: 1 };
  if (building.kind === "market") return { key: `market-frame-${animationFrame(time + 260, 0.84)}`, scale: 0.84, lift: 2 };
  if (building.kind === "substation") return { key: `substation-frame-${animationFrame(time + 610, 0.66)}`, scale: 0.83, lift: 0 };
  if (building.kind === "waterfront") return { key: `waterfront-frame-${animationFrame(time, 0.62)}`, scale: 0.9, lift: 2 };
  if (building.kind === "treatment") return { key: `waterworks-frame-${animationFrame(time, 0.78)}`, scale: 0.88, lift: 2 };
  if (building.kind === "solarSite" && projectComplete(state, "solarFarm")) return { key: `solar-frame-${animationFrame(time, 0.92)}`, scale: 0.93, lift: 10 };
  if (building.kind === "wetlandSite" && projectComplete(state, "wetlandRestoration")) return { key: `wetland-frame-${animationFrame(time + 330, 0.94)}`, scale: 0.98, lift: 13 };
  const art = buildingArt[building.kind];
  return art ? { ...art } : null;
}

function drawBuilding(ctx, building, state, time) {
  const center = iso(building.x + ((building.w || 1) - 1) / 2, building.y + ((building.h || 1) - 1) / 2);

  if (building.kind === "powerPlant") {
    const art = buildingSprite(building, state, time);
    if (!drawImage(ctx, art.key, center.x, center.y + art.lift, art.scale)) fallbackBuilding(ctx, center.x, center.y, 120, 90);
    if (projectActive(state, "scrubber") || projectActive(state, "cooling")) drawImage(ctx, "barriers", center.x + 15, center.y + 18, 0.65);
    return;
  }

  if (building.kind === "solarSite") {
    if (!projectComplete(state, "solarFarm")) drawConstruction(ctx, building, state, time, "solarFarm");
    else {
      const art = buildingSprite(building, state, time);
      drawImage(ctx, art.key, center.x, center.y + art.lift, art.scale);
    }
    return;
  }

  if (building.kind === "wetlandSite") {
    if (!projectComplete(state, "wetlandRestoration")) drawConstruction(ctx, building, state, time, "wetlandRestoration");
    else {
      const art = buildingSprite(building, state, time);
      drawImage(ctx, art.key, center.x, center.y + art.lift, art.scale);
      if (state.metrics.habitat > 55) drawBirds(ctx, center.x, center.y - 76, time);
    }
    return;
  }

  const art = buildingSprite(building, state, time);
  if (!art || !drawImage(ctx, art.key, center.x, center.y + art.lift, art.scale)) fallbackBuilding(ctx, center.x, center.y);
}

function drawBirds(ctx, x, y, time) {
  const flap = Math.floor(time / 160) % 2;
  ctx.strokeStyle = "#f4edd5";
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    const bx = Math.round(x + i * 17 + Math.sin(time / 900 + i) * 7);
    const by = Math.round(y - i * 7 + Math.cos(time / 700 + i) * 4);
    ctx.beginPath();
    ctx.moveTo(bx - 5, by + (flap ? 2 : 0));
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + 5, by + (flap ? 2 : 0));
    ctx.stroke();
  }
}

function drawPowerLines(ctx) {
  const points = [iso(13.5, 12.5, 24), iso(15, 8, 28), iso(9, 9, 18), iso(4, 10, 18)];
  ctx.strokeStyle = "rgba(255, 220, 75, .9)";
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function movingItems(time) {
  const west = (time / 6500) % 1;
  const east = (time / 7800 + 0.42) % 1;
  const farm = (time / 9200) % 1;
  const river = (time / 11500 + 0.32) % 1;
  return [
    { x: 0.6 + west * 6.7, y: 9, key: "truck", scale: 0.55, flip: true },
    { x: 10.2 + east * 6.6, y: 9, key: "car", scale: 0.58, flip: true },
    { x: 1.2 + farm * 5.1, y: 5.4, key: "tractor", scale: 0.48, flip: true },
    { x: 8.55, y: 2 + river * 14, key: "boat", scale: 0.5, flip: false },
  ];
}

function imageMask(key) {
  if (alphaMasks.has(key)) return alphaMasks.get(key);
  const image = sprites[key];
  if (!image?.complete || !image.naturalWidth) return null;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const mask = { width: canvas.width, height: canvas.height, alpha: context.getImageData(0, 0, canvas.width, canvas.height).data };
  alphaMasks.set(key, mask);
  return mask;
}

function outlineImage(key, color) {
  const cacheKey = `${key}:${color}`;
  if (outlineSprites.has(cacheKey)) return outlineSprites.get(cacheKey);
  const image = sprites[key];
  if (!image?.complete || !image.naturalWidth) return null;
  const padding = 4;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth + padding * 2;
  canvas.height = image.naturalHeight + padding * 2;
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = false;
  for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2]]) {
    context.drawImage(image, padding + dx, padding + dy);
  }
  context.globalCompositeOperation = "source-in";
  context.fillStyle = color;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = "destination-out";
  context.drawImage(image, padding, padding);
  outlineSprites.set(cacheKey, canvas);
  return canvas;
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

function spritePlacement(building, state, time = 0) {
  const art = buildingSprite(building, state, time);
  if (!art) return null;
  const center = iso(building.x + ((building.w || 1) - 1) / 2, building.y + ((building.h || 1) - 1) / 2);
  return { ...art, x: center.x, baseline: center.y + art.lift };
}

function pointHitsSprite(building, x, y, state, time = 0) {
  const placement = spritePlacement(building, state, time);
  if (!placement) return pointInFootprint(building, x, y);
  const mask = imageMask(placement.key);
  if (!mask) return pointInFootprint(building, x, y);
  const left = placement.x - mask.width * placement.scale / 2;
  const top = placement.baseline - mask.height * placement.scale;
  const sx = Math.floor((x - left) / placement.scale);
  const sy = Math.floor((y - top) / placement.scale);
  if (sx < 0 || sy < 0 || sx >= mask.width || sy >= mask.height) return false;
  for (let ox = -1; ox <= 1; ox += 1) {
    for (let oy = -1; oy <= 1; oy += 1) {
      const px = sx + ox;
      const py = sy + oy;
      if (px >= 0 && py >= 0 && px < mask.width && py < mask.height && mask.alpha[(py * mask.width + px) * 4 + 3] > 48) return true;
    }
  }
  return false;
}

function drawSelection(ctx, building, state, time, hover = false) {
  const placement = spritePlacement(building, state, time);
  const color = hover ? "#eef7d2" : "#ffd45d";
  const alpha = hover ? 0.72 : 0.84 + Math.sin(time / 240) * 0.12;
  if (placement) {
    const outline = outlineImage(placement.key, color);
    const image = sprites[placement.key];
    if (outline && image?.naturalWidth) {
      const padding = 4 * placement.scale;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        outline,
        Math.round(placement.x - image.naturalWidth * placement.scale / 2 - padding),
        Math.round(placement.baseline - image.naturalHeight * placement.scale - padding),
        Math.round(outline.width * placement.scale),
        Math.round(outline.height * placement.scale),
      );
      ctx.restore();
      return;
    }
  }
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
    const building = BUILDINGS.find((item) => item.id === targets[project.kind]);
    const position = buildingPosition(building);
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
  return { x: p.x, y: p.y - Math.min(112, lift * 0.58) };
}

export function pickBuilding(x, y, state, time = 0) {
  return [...BUILDINGS]
    .sort((a, b) => b.x + b.y - (a.x + a.y))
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

function drawBackdrop(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  sky.addColorStop(0, "#75b9c4");
  sky.addColorStop(0.48, "#cde1bd");
  sky.addColorStop(1, "#8dab75");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  ctx.fillStyle = "rgba(255, 250, 222, .38)";
  for (let i = 0; i < 5; i += 1) {
    const x = (i * 287 + time / 120) % (WORLD.width + 220) - 110;
    const y = 42 + (i % 3) * 25;
    const cloud = [
      { x: x - 42, y: y + 6 }, { x: x - 22, y: y - 5 }, { x: x + 2, y: y - 11 },
      { x: x + 27, y: y - 3 }, { x: x + 48, y: y + 8 }, { x: x + 32, y: y + 14 },
      { x: x - 31, y: y + 14 },
    ];
    polygon(ctx, cloud, "rgba(255, 250, 222, .38)");
  }
}

export function render(ctx, state, ui, time) {
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, WORLD.width, WORLD.height);
  drawBackdrop(ctx, time);
  drawWorldBase(ctx);

  const tiles = [];
  for (let y = 0; y < WORLD.rows; y += 1) {
    for (let x = 0; x < WORLD.cols; x += 1) {
      tiles.push({ x, y, kind: terrainKind(x, y), variant: (x * 7 + y * 13) % 4 });
    }
  }
  tiles.sort((a, b) => a.x + a.y - (b.x + b.y));
  for (const item of tiles) drawTerrainTile(ctx, item.x, item.y, item.kind, item.variant, ui.overlay, state, time);

  const hoveredRegion = LAND_REGIONS.find(region => region.id === ui.hoverRegion);
  const selectedRegion = LAND_REGIONS.find(region => region.id === ui.selectedRegion);
  if (hoveredRegion && hoveredRegion !== selectedRegion) drawRegionHighlight(ctx, hoveredRegion);
  if (selectedRegion) drawRegionHighlight(ctx, selectedRegion, true);

  const trees = [
    [1, 7], [3, 7], [5, 6], [6, 3], [11, 2], [13, 3], [15, 5], [16, 7],
    [1, 15], [5, 15], [11, 16], [16, 12], [12, 5], [6, 16], [14, 6], [2, 5],
  ];
  const items = trees.map(([x, y], index) => ({
    x,
    y,
    draw: () => drawImage(ctx, index % 4 === 1 ? "conifer" : "deciduous", iso(x, y).x, iso(x, y).y + 4, index % 3 ? 0.7 : 0.78),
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
        const p = iso(mover.x, mover.y, 3);
        drawImage(ctx, mover.key, p.x, p.y + 8, mover.scale, 1, mover.flip);
      },
    });
  }
  items.sort((a, b) => a.x + a.y - (b.x + b.y));
  for (const item of items) item.draw();

  if (ui.overlay === "power") drawPowerLines(ctx);
  drawProgress(ctx, state);

  const target = BUILDINGS.find((building) =>
    (ui.buildTarget === "solarFarm" && building.id === "solar-site") ||
    (ui.buildTarget === "wetlandRestoration" && building.id === "wetland-site"),
  );
  const hover = BUILDINGS.find((building) => building.id === ui.hover);
  const selected = BUILDINGS.find((building) => building.id === ui.selected);
  if (target) drawSelection(ctx, target, state, time);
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
