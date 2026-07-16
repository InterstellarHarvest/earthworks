import { WORLD, BUILDINGS, terrainKind } from "./data.js";
import { projectComplete, projectActive } from "./simulation.js";

const ASSET_ROOT = "./assets/sprites";
const spriteSources = {
  "power-dirty": `${ASSET_ROOT}/buildings/power-dirty.png`,
  "power-clean": `${ASSET_ROOT}/buildings/power-clean.png`,
  "town-hall": `${ASSET_ROOT}/buildings/town-hall.png`,
  farmstead: `${ASSET_ROOT}/buildings/farmstead.png`,
  market: `${ASSET_ROOT}/buildings/market.png`,
  school: `${ASSET_ROOT}/buildings/school.png`,
  homes: `${ASSET_ROOT}/buildings/homes.png`,
  waterworks: `${ASSET_ROOT}/buildings/waterworks.png`,
  substation: `${ASSET_ROOT}/buildings/substation.png`,
  "solar-farm": `${ASSET_ROOT}/buildings/solar-farm.png`,
  wetland: `${ASSET_ROOT}/buildings/wetland.png`,
  waterfront: `${ASSET_ROOT}/buildings/waterfront.png`,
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
  waterfront: { key: "waterfront", scale: 0.94, lift: 1 },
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
    const intensity = Math.max(0, 1 - Math.hypot(x - 13, y - 12) / 12) * (state.metrics.emissions / 100);
    return intensity < 0.08 ? null : `rgba(210, ${Math.round(110 + intensity * 38)}, 42, ${0.1 + intensity * 0.34})`;
  }
  if (kind === "water" && (x === 8 || x === 9)) {
    const downstream = y >= 11;
    const intensity = downstream ? state.metrics.thermal / 90 : state.metrics.nutrients / 130;
    return downstream ? `rgba(225, 77, 45, ${0.12 + intensity * 0.4})` : `rgba(192, 169, 38, ${0.1 + intensity * 0.26})`;
  }
  return kind === "power" ? "rgba(15, 30, 31, .22)" : null;
}

function drawTerrainTile(ctx, x, y, kind, variant, overlay, state, time) {
  const points = tilePoints(x, y);
  const center = iso(x, y);
  const palette = colors[kind];

  if (kind === "water") {
    polygon(ctx, points, palette[0], palette[1]);
    const phase = Math.floor(time / 180 + x * 2 + y) % 5;
    ctx.fillStyle = phase < 3 ? palette[2] : "#3ea1c2";
    ctx.fillRect(center.x - 18 + phase * 3, center.y - 4, 14, 2);
    ctx.fillStyle = "#1d6688";
    ctx.fillRect(center.x + 3 - phase, center.y + 5, 12, 2);
  } else {
    polygon(ctx, points, palette[0], palette[1]);
    const key = kind === "wetland" ? "grass" : kind;
    const image = sprites[key];
    if (image?.complete && image.naturalWidth) {
      const width = WORLD.tileW + 6;
      const height = Math.round((image.naturalHeight / image.naturalWidth) * width);
      ctx.save();
      ctx.globalAlpha = kind === "grass" ? 0.78 : 0.9;
      ctx.drawImage(image, Math.round(center.x - width / 2), Math.round(center.y + WORLD.tileH / 2 + 4 - height), width, height);
      ctx.restore();
    }
    if (kind === "wetland" && (x * 3 + y + variant) % 4 === 0) {
      drawImage(ctx, "marsh", center.x, center.y + 12, 0.42, 0.8);
    }
  }

  if (kind === "grass" && variant === 1) {
    ctx.fillStyle = palette[2];
    ctx.fillRect(center.x - 9, center.y - 2, 3, 2);
    ctx.fillRect(center.x + 10, center.y + 3, 3, 2);
  }
  if (kind === "road" && x % 2 === 0) {
    ctx.fillStyle = "#e5bd4d";
    ctx.fillRect(center.x - 7, center.y - 1, 13, 2);
  }
  if ((x === 7 || x === 10) && y !== 9) {
    ctx.strokeStyle = "rgba(232, 215, 149, .42)";
    ctx.lineWidth = 2;
    const edge = x === 7 ? [points[0], points[1]] : [points[3], points[0]];
    ctx.beginPath();
    ctx.moveTo(edge[0].x, edge[0].y);
    ctx.lineTo(edge[1].x, edge[1].y);
    ctx.stroke();
  }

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

function drawBuilding(ctx, building, state, time) {
  const center = iso(building.x + ((building.w || 1) - 1) / 2, building.y + ((building.h || 1) - 1) / 2);

  if (building.kind === "powerPlant") {
    const upgraded = projectComplete(state, "scrubber") && projectComplete(state, "cooling");
    if (!drawImage(ctx, upgraded ? "power-clean" : "power-dirty", center.x, center.y + 12, 1.03)) fallbackBuilding(ctx, center.x, center.y, 120, 90);
    if (projectActive(state, "scrubber") || projectActive(state, "cooling")) drawImage(ctx, "barriers", center.x + 15, center.y + 18, 0.65);
    if (state.metrics.plant > 0) {
      const clean = projectComplete(state, "scrubber");
      const count = clean ? 2 : 4;
      for (let i = 0; i < count; i += 1) {
        const rise = (time / 28 + i * 26) % 100;
        const drift = Math.sin((time + i * 500) / 700) * 9 + rise * 0.16;
        drawImage(ctx, "smoke", center.x - 42 + drift, center.y - 118 - rise, clean ? 0.27 : 0.38, clean ? 0.18 : 0.34);
      }
    }
    return;
  }

  if (building.kind === "solarSite") {
    if (!projectComplete(state, "solarFarm")) drawConstruction(ctx, building, state, time, "solarFarm");
    else {
      drawImage(ctx, "solar-farm", center.x, center.y + 10, 1.08);
      if (Math.floor(time / 520) % 4 === 0) {
        ctx.fillStyle = "rgba(255, 246, 173, .9)";
        ctx.fillRect(center.x - 18, center.y - 67, 3, 3);
        ctx.fillRect(center.x - 21, center.y - 64, 9, 1);
        ctx.fillRect(center.x - 18, center.y - 67, 1, 9);
      }
    }
    return;
  }

  if (building.kind === "wetlandSite") {
    if (!projectComplete(state, "wetlandRestoration")) drawConstruction(ctx, building, state, time, "wetlandRestoration");
    else {
      drawImage(ctx, "wetland", center.x, center.y + 13, 1.1);
      if (state.metrics.habitat > 55) drawBirds(ctx, center.x, center.y - 76, time);
    }
    return;
  }

  const art = buildingArt[building.kind];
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
  const points = [iso(13, 12, 24), iso(15, 9, 28), iso(9, 9, 18), iso(4, 10, 18)];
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
  const east = 1 - ((time / 7800 + 0.2) % 1);
  const farm = (time / 9200) % 1;
  const river = (time / 11500 + 0.32) % 1;
  return [
    { x: 0.6 + west * 6.7, y: 9, key: "truck", scale: 0.55, flip: false },
    { x: 10.2 + east * 6.6, y: 9, key: "car", scale: 0.58, flip: true },
    { x: 1.2 + farm * 5.1, y: 5.4, key: "tractor", scale: 0.48, flip: false },
    { x: 8.55, y: 2 + river * 14, key: "boat", scale: 0.5, flip: river > 0.5 },
  ];
}

function drawSelection(ctx, building, time) {
  const width = building.w || 1;
  const height = building.h || 1;
  const p = iso(building.x + (width - 1) / 2, building.y + (height - 1) / 2);
  const pulse = 0.78 + Math.sin(time / 180) * 0.18;
  ctx.strokeStyle = `rgba(255, 239, 126, ${pulse})`;
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 4]);
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 4, width * WORLD.tileW * 0.58, height * WORLD.tileH * 0.72, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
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

export function pickBuilding(x, y) {
  return [...BUILDINGS]
    .sort((a, b) => b.x + b.y - (a.x + a.y))
    .find((building) => {
      const width = building.kind === "powerPlant" || building.w ? 170 : building.kind === "homes" ? 145 : 130;
      const height = building.kind === "market" || building.kind === "substation" ? 180 : building.kind === "powerPlant" ? 175 : 150;
      const center = iso(building.x + ((building.w || 1) - 1) / 2, building.y + ((building.h || 1) - 1) / 2);
      return x >= center.x - width / 2 && x <= center.x + width / 2 && y >= center.y - height && y <= center.y + 28;
    }) || null;
}

function drawBackdrop(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  sky.addColorStop(0, "#88b9ad");
  sky.addColorStop(0.5, "#c7d8ad");
  sky.addColorStop(1, "#879b6e");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  ctx.fillStyle = "rgba(255, 246, 205, .24)";
  for (let i = 0; i < 7; i += 1) {
    const x = (i * 233 + time / 85) % (WORLD.width + 190) - 95;
    const y = 46 + (i % 3) * 24;
    ctx.fillRect(Math.round(x), y, 86, 7);
    ctx.fillRect(Math.round(x + 18), y - 7, 48, 8);
  }

  ctx.fillStyle = "rgba(42, 80, 68, .18)";
  for (let i = 0; i < 9; i += 1) {
    const x = i * 170 - 60;
    ctx.fillRect(x, 152 - (i % 3) * 14, 190, 70);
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
  if (target) drawSelection(ctx, target, time);
  if (hover && hover !== selected) drawSelection(ctx, hover, time);
  if (selected) drawSelection(ctx, selected, time);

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
