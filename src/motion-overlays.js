import { configureCanvasImageSmoothing } from "./canvas-render-quality.js";

const DEFAULTS_URL = new URL("../assets/data/motion-overlay-defaults.json", import.meta.url);

let approvedDefaults = Object.freeze({});

export const APPROVED_FUTURE_MOTION_OVERLAY_IDS = Object.freeze([
  "renewable-grid/wind-turbine/rotor",
  "water-waste/wastewater-treatment/aeration",
  "water-waste/wastewater-treatment/channel-flow",
  "water-waste/stormwater-pump-station/warning-beacon",
  "renewable-grid/geothermal-plant/white-steam",
  "water-waste/compost-facility/clean-steam",
  "water-waste/hazardous-waste-facility/warning",
  "renewable-grid/battery-storage/fault-status",
  "energy/coal/operational-steam",
  "energy/gas-combined/exhaust",
  "renewable-grid/hydro-powerhouse/gate-water",
  "renewable-grid/hydro-powerhouse/spill",
  "water-waste/landfill/gas",
  "renewable-grid/transmission-tower/fault-effects",
  "water-waste/stormwater-pump-station/pump-rotation",
  "renewable-grid/battery-storage/charge-indicators",
  "energy/coal/conveyor",
]);

export const PROTOTYPE_MOTION_OVERLAY_IDS = Object.freeze([]);

export const RUNTIME_MOTION_OVERLAY_IDS = Object.freeze([
  "current/power-plant/exhaust",
  "current/power-plant/steam",
  "current/power-plant/water",
  "current/power-plant/fault-status",
  "current/waterworks/basin-water",
  "current/solar-facility/glint",
  "current/farmstead/windmill",
  "current/substation/fault-sparks",
  "current/substation/fault-status",
  "current/town-hall/flag",
  "current/waterfront/waterwheel",
  "current/waterfront/water",
  "elements/marsh/ripple",
  "elements/marsh/reeds",
  "elements/marsh/wildlife",
  "current/construction/warning-light",
  "elements/shore/wave-edge",
  "elements/water/ripple",
  "elements/water/foam",
  "elements/water/debris",
  "elements/boat/wake",
  "elements/boat/exhaust",
  ...APPROVED_FUTURE_MOTION_OVERLAY_IDS,
]);

const clone = value => JSON.parse(JSON.stringify(value));

export function setMotionOverlayDefaults(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError("Motion-overlay defaults must be an object.");
  approvedDefaults = Object.freeze(clone(value));
  for (const id of RUNTIME_MOTION_OVERLAY_IDS) {
    if (!approvedDefaults[id]) throw new Error(`Missing runtime motion-overlay defaults for ${id}`);
  }
}

export async function loadMotionOverlayDefaults() {
  const response = await fetch(DEFAULTS_URL);
  if (!response.ok) throw new Error(`Motion-overlay defaults failed to load: ${response.status}`);
  setMotionOverlayDefaults(await response.json());
}

export function motionOverlayDefaults(id) {
  const value = approvedDefaults[id];
  return value ? clone(value) : null;
}

function hashValue(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function randomUnit(seed) {
  let value = seed >>> 0;
  value += 0x6d2b79f5;
  value = Math.imul(value ^ value >>> 15, value | 1);
  value ^= value + Math.imul(value ^ value >>> 7, value | 61);
  return ((value ^ value >>> 14) >>> 0) / 4294967296;
}

function pointInPolygon([x, y], polygon) {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
    const [xi, yi] = polygon[index];
    const [xj, yj] = polygon[previous];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function deterministicPoint(polygon, seed, existing) {
  const xs = polygon.map(point => point[0]);
  const ys = polygon.map(point => point[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const x = Math.round(minX + randomUnit(seed + attempt * 2) * (maxX - minX));
    const y = Math.round(minY + randomUnit(seed + attempt * 2 + 1) * (maxY - minY));
    const point = [x, y];
    if (pointInPolygon(point, polygon) && existing.every(other => Math.hypot(other[0] - x, other[1] - y) >= 8)) return point;
  }
  return clone(polygon[0]);
}

export function deterministicOverlayState(id, tileX, tileY, options = {}) {
  const state = motionOverlayDefaults(id);
  if (!state) throw new Error(`Unknown motion overlay ${id}`);
  const seed = hashValue(`${id}:${tileX}:${tileY}`);
  if (Number.isInteger(options.randomCountMax)) state.count = seed % (options.randomCountMax + 1);
  if (state.bounds && state.positions) {
    const positions = [];
    for (let index = 0; index < state.positions.length; index += 1) {
      positions.push(deterministicPoint(state.bounds, seed + index * 977, positions));
    }
    state.positions = positions;
  }
  return state;
}

export function spriteMotionPlacement(width, height, x, baseline, scale, flip = false) {
  const top = Math.round(baseline - height * scale);
  if (flip) {
    return { left: Math.round(x + width * scale / 2), top, scaleX: -scale, scaleY: scale };
  }
  return { left: Math.round(x - width * scale / 2), top, scaleX: scale, scaleY: scale };
}

function activePositions(state) {
  return (state.positions || []).slice(0, state.count ?? state.positions?.length ?? 0);
}

function pixelDisc(ctx, cx, cy, radius, color) {
  ctx.fillStyle = color;
  for (let y = -radius; y <= radius; y += 1) {
    for (let x = -radius; x <= radius; x += 1) {
      if (x * x + y * y <= radius * radius) ctx.fillRect(cx + x, cy + y, 1, 1);
    }
  }
}

function arc(ctx, cx, cy, rx, ry, start, end, color, rotation = 0) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, rotation * Math.PI / 180, start * Math.PI / 180, end * Math.PI / 180);
  ctx.stroke();
}

function drawRipples(ctx, state, frame) {
  for (const [cx, cy] of activePositions(state)) {
    const phase = frame - 1;
    const outer = state.spread + phase;
    const inner = Math.max(3, Math.floor(state.spread / 2) - phase);
    arc(ctx, cx, cy + 0.5, outer, 3.5, 12, 168, "rgba(151,229,239,.86)", state.rotation);
    arc(ctx, cx, cy + 1, inner, 2, 194, 346, "rgba(151,229,239,.86)", state.rotation);
  }
}

const PLUME_STYLES = {
  "current/power-plant/exhaust": [[128, 120, 116, 0.78], 4],
  "current/power-plant/steam": [[225, 232, 229, 0.67], 4],
  "elements/boat/exhaust": [[113, 113, 108, 0.57], 4],
  "elements/emissions/gray-smoke": [[140, 140, 136, 0.76], 5],
  "elements/emissions/black-smoke": [[75, 75, 72, 0.84], 5],
  "elements/emissions/white-steam": [[230, 236, 233, 0.73], 5],
  "elements/emissions/dust": [[176, 165, 144, 0.61], 4],
  "energy/coal/stack-smoke": [[91, 88, 85, 0.8], 4],
  "energy/gas-combined/stack-steam": [[225, 232, 229, 0.67], 4],
  "energy/nuclear/cooling-steam": [[232, 238, 235, 0.69], 4],
  "renewable-grid/geothermal-plant/white-steam": [[230, 236, 233, 0.69], 4],
  "neighborhood/grain-elevator/dust": [[176, 165, 144, 0.61], 4],
  "water-waste/compost-facility/clean-steam": [[230, 236, 233, 0.61], 3],
  "energy/coal/operational-steam": [[230, 236, 233, 0.65], 3],
  "energy/gas-combined/exhaust": [[126, 123, 115, 0.71], 4],
  "water-waste/landfill/gas": [[155, 166, 145, 0.53], 3],
};

function drawPlumes(ctx, id, state, frame) {
  const [channels, density] = PLUME_STYLES[id];
  const color = `rgba(${channels.join(",")})`;
  const phase = [[0, 0], [1, -1], [2, -1]][frame];
  for (const [anchorX, anchorY] of activePositions(state)) {
    for (let index = 0; index < density; index += 1) {
      const radius = Math.max(1, state.size - 2 + Math.min(index, 2));
      const travel = index * (state.size + 1) + phase[0];
      const x = anchorX + travel;
      const y = anchorY - 2 - index * Math.max(2, state.size - 1) + phase[1];
      pixelDisc(ctx, x, y, radius, color);
    }
  }
}

function drawGlint(ctx, state, frame) {
  const point = state.positions[frame % state.positions.length];
  const [x, y] = point;
  ctx.strokeStyle = "rgba(244,249,194,.94)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - 3, y);
  ctx.lineTo(x + 3, y);
  ctx.moveTo(x, y - 3);
  ctx.lineTo(x, y + 3);
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.fillRect(x, y, 1, 1);
}

function drawRotor(ctx, state, frame) {
  const [cx, cy] = state.positions[0];
  const angle = frame * Math.PI / 6;
  ctx.strokeStyle = "#dad3b7";
  ctx.lineWidth = 1;
  for (let arm = 0; arm < 4; arm += 1) {
    const theta = angle + arm * Math.PI / 2;
    const x = Math.round(cx + Math.cos(theta) * 9);
    const y = Math.round(cy + Math.sin(theta) * 9);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.fillStyle = "#747169";
    ctx.fillRect(x - 1, y - 1, 3, 3);
  }
  pixelDisc(ctx, cx, cy, 2, "#665d4e");
}

function drawPumpRotors(ctx, state, frame) {
  const angle = frame * Math.PI / 6;
  for (const [cx, cy] of activePositions(state)) {
    const endpoints = [];
    for (let arm = 0; arm < 4; arm += 1) {
      const theta = angle + arm * Math.PI / 2;
      endpoints.push([
        Math.round(cx + Math.cos(theta) * 5),
        Math.round(cy + Math.sin(theta) * 5),
      ]);
    }
    ctx.strokeStyle = "#2b3331";
    ctx.lineWidth = 3;
    for (const [x, y] of endpoints) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "#dad3b7";
    ctx.lineWidth = 1;
    for (const [x, y] of endpoints) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = "#2b3331";
      ctx.fillRect(x - 1, y - 1, 3, 3);
      ctx.fillStyle = "#747169";
      ctx.fillRect(x, y, 1, 1);
    }
    pixelDisc(ctx, cx, cy, 2, "#665d4e");
  }
}

function drawIndicators(ctx, state, frame) {
  activePositions(state).forEach(([x, y], index) => {
    ctx.fillStyle = "#1f3b30";
    ctx.fillRect(x - 2, y - 1, 5, 3);
    if ((frame + index) % 3 !== 1) {
      ctx.fillStyle = "#70f28f";
      ctx.fillRect(x - 1, y, 3, 2);
      ctx.fillStyle = "#e2ffd4";
      ctx.fillRect(x, y, 1, 1);
    }
  });
}

function drawConveyor(ctx, state, frame) {
  const [[x1, y1], [x2, y2]] = state.positions;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.max(1, Math.hypot(dx, dy));
  for (let distance = frame * 4; distance < length; distance += 12) {
    const ratio = distance / length;
    const x = Math.round(x1 + dx * ratio);
    const y = Math.round(y1 + dy * ratio);
    ctx.fillStyle = "#161918";
    ctx.fillRect(x - 2, y - 1, 5, 3);
    ctx.fillStyle = "#696c6a";
    ctx.fillRect(x - 1, y, 3, 1);
  }
}

function drawWindRotor(ctx, state, frame) {
  const [cx, cy] = state.positions[0];
  const angle = frame * Math.PI * 2 / 9;
  const rotation = state.rotation * Math.PI / 180;
  const cosRotation = Math.cos(rotation);
  const sinRotation = Math.sin(rotation);
  for (let blade = 0; blade < 3; blade += 1) {
    const theta = angle + blade * Math.PI * 2 / 3;
    const localX = Math.cos(theta) * state.radiusX;
    const localY = Math.sin(theta) * state.radiusY;
    const tipX = Math.round(cx + localX * cosRotation - localY * sinRotation);
    const tipY = Math.round(cy + localX * sinRotation + localY * cosRotation);
    const shoulderX = Math.round(cx + localX * 0.28 * cosRotation - localY * 0.28 * sinRotation);
    const shoulderY = Math.round(cy + localX * 0.28 * sinRotation + localY * 0.28 * cosRotation);
    const normalX = -Math.sin(theta);
    const normalY = Math.cos(theta);
    ctx.fillStyle = "#daded5";
    ctx.strokeStyle = "#646c69";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.round(normalX * 1.5), cy + Math.round(normalY * 1.5));
    ctx.lineTo(shoulderX + Math.round(normalX * 2), shoulderY + Math.round(normalY * 2));
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(shoulderX - Math.round(normalX * 1.5), shoulderY - Math.round(normalY * 1.5));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  pixelDisc(ctx, cx, cy, 3, "#8e9591");
  ctx.strokeStyle = "#4a504e";
  ctx.strokeRect(cx - 3, cy - 3, 6, 6);
}

function drawSparks(ctx, state, frame) {
  const patterns = [[0, 0, 4, -5], [0, 0, -5, -4], [0, 0, 0, -7]];
  activePositions(state).forEach(([x, y], index) => {
    const [x1, y1, x2, y2] = patterns[(frame + index) % patterns.length];
    ctx.strokeStyle = "#ffc135";
    ctx.beginPath();
    ctx.moveTo(x + x1, y + y1);
    ctx.lineTo(x + x2, y + y2);
    ctx.stroke();
    ctx.fillStyle = "#fff8af";
    ctx.fillRect(x + x1, y + y1, 1, 1);
  });
}

function drawFlag(ctx, state, frame) {
  const [x, y] = state.positions[0];
  const shapes = [
    [[x, y], [x + 9, y + 2], [x + 7, y + 5], [x, y + 4]],
    [[x, y], [x + 8, y + 1], [x + 10, y + 4], [x, y + 5]],
    [[x, y], [x + 7, y + 2], [x + 9, y + 6], [x, y + 4]],
  ];
  ctx.fillStyle = "#35978f";
  ctx.beginPath();
  shapes[frame].forEach(([px, py], index) => index ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
  ctx.closePath();
  ctx.fill();
}

function drawWheel(ctx, state, frame) {
  const [cx, cy] = state.positions[0];
  const angle = -frame * Math.PI / 9;
  const rotation = state.rotation * Math.PI / 180;
  const cosR = Math.cos(rotation);
  const sinR = Math.sin(rotation);
  ctx.fillStyle = "#523622";
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(1, state.radiusX - 2), Math.max(1, state.radiusY - 2), rotation, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#905b2c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, state.radiusX, state.radiusY, rotation, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(211,151,75,.92)";
  ctx.lineWidth = 1;
  for (let spoke = 0; spoke < 6; spoke += 1) {
    const theta = angle + spoke * Math.PI / 3;
    const px = Math.cos(theta) * state.radiusX;
    const py = Math.sin(theta) * state.radiusY;
    const x = Math.round(cx + px * cosR - py * sinR);
    const y = Math.round(cy + px * sinR + py * cosR);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  ctx.fillStyle = "#70492a";
  ctx.fillRect(cx - 2, cy - 2, 5, 5);
}

function drawReeds(ctx, state, frame) {
  activePositions(state).forEach(([x, groundY], index) => {
    const lean = [-1, 0, 1][(frame + index) % 3];
    const top = groundY - 13 - index % 2;
    ctx.strokeStyle = "rgba(77,134,61,.92)";
    ctx.beginPath();
    ctx.moveTo(x, groundY);
    ctx.lineTo(x + lean, top);
    ctx.stroke();
    ctx.fillStyle = "rgba(113,75,43,.92)";
    ctx.fillRect(x + lean - 1, top - 2, 3, 5);
  });
}

function drawWildlife(ctx, state, frame) {
  activePositions(state).forEach(([x, y]) => {
    const wings = [[-4, -2, 4, 2], [-4, 0, 4, 0], [-4, 2, 4, -2]][frame];
    ctx.strokeStyle = "rgba(190,231,224,.82)";
    ctx.beginPath();
    ctx.moveTo(x + wings[0], y + wings[1]);
    ctx.lineTo(x, y);
    ctx.lineTo(x + wings[2], y + wings[3]);
    ctx.stroke();
    ctx.strokeStyle = "#275d76";
    ctx.beginPath();
    ctx.moveTo(x, y - 2);
    ctx.lineTo(x, y + 3);
    ctx.stroke();
    ctx.fillStyle = "#e7b741";
    ctx.fillRect(x, y - 3, 1, 1);
  });
}

function drawWarning(ctx, state, frame) {
  activePositions(state).slice(0, 2).forEach(([x, y], index) => {
    if ((frame + index) % 3 === 1) return;
    pixelDisc(ctx, x, y, state.size, "rgba(255,151,31,.86)");
    pixelDisc(ctx, x, y, Math.max(1, Math.floor(state.size / 2)), "#fff6b1");
  });
}

function drawWaveEdge(ctx, state, frame) {
  for (let index = 0; index + 1 < state.positions.length; index += 2) {
    const [[x1, y1], [x2, y2]] = state.positions.slice(index, index + 2);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
    for (let step = frame * 4 % 13; step < steps; step += 13) {
      const x = Math.round(x1 + dx * step / steps);
      const y = Math.round(y1 + dy * step / steps);
      arc(ctx, x + 0.5, y + 0.5, 5.5, 2.5, 190, 350, "rgba(218,244,239,.88)");
    }
  }
}

function drawFoam(ctx, state, frame) {
  const patterns = [[[0, 0], [3, 1], [-3, 1]], [[1, 0], [4, 1], [-2, 2]], [[0, 1], [3, 2], [-4, 0]]];
  activePositions(state).forEach(([cx, cy]) => {
    patterns[frame].forEach(([dx, dy], index) => {
      pixelDisc(
        ctx,
        cx + Math.round(dx * state.size / 2),
        cy + Math.round(dy * state.size / 2),
        Math.max(1, Math.round(state.size / 2)),
        index ? "rgba(225,247,243,.7)" : "rgba(238,253,249,.9)",
      );
    });
  });
}

function drawDebris(ctx, state, frame) {
  const colors = ["#2c4f32", "#a83a31", "#181d1b", "#b7ae84", "#495b45", "#763026"];
  ctx.lineWidth = Math.max(1, Math.floor(state.size / 2));
  activePositions(state).forEach(([x, y], index) => {
    const drift = (frame + index) % 3 - 1;
    ctx.strokeStyle = colors[index % colors.length];
    ctx.beginPath();
    ctx.moveTo(x + drift, y);
    ctx.lineTo(x + drift + state.size + 1, y + Math.max(1, Math.floor(state.size / 2)));
    ctx.stroke();
  });
}

function drawWake(ctx, state, frame) {
  const [apex, upper, lower] = state.positions;
  const phase = (frame + 1) / 5;
  for (const end of [upper, lower]) {
    ctx.strokeStyle = "rgba(218,244,242,.88)";
    ctx.beginPath();
    ctx.moveTo(...apex);
    ctx.lineTo(...end);
    ctx.stroke();
    ctx.strokeStyle = "rgba(238,252,249,.7)";
    ctx.beginPath();
    ctx.moveTo(Math.round(apex[0] + (end[0] - apex[0]) * phase), Math.round(apex[1] + (end[1] - apex[1]) * phase));
    ctx.lineTo(...end);
    ctx.stroke();
  }
}

function drawFault(ctx, state, frame) {
  if (frame === 1) return;
  const [x, y] = state.positions[0];
  const half = Math.max(2, Math.round(state.size / 2));
  ctx.beginPath();
  ctx.moveTo(x + 1, y - state.size);
  ctx.lineTo(x - half, y);
  ctx.lineTo(x - 1, y);
  ctx.lineTo(x - half + 1, y + state.size);
  ctx.lineTo(x + half, y - 2);
  ctx.lineTo(x + 1, y - 2);
  ctx.closePath();
  ctx.fillStyle = "#ffcd36";
  ctx.fill();
  if (state.outline) {
    ctx.strokeStyle = state.outlineColor;
    ctx.lineWidth = state.outlineThickness;
    ctx.lineJoin = "miter";
    ctx.stroke();
  }
}

function drawNativeOverlay(ctx, id, state, time, frameOffset) {
  const frameCount = id === "current/solar-facility/glint" ? 4 : 3;
  const frame = (Math.floor(time / 360) + frameOffset) % frameCount;
  if (PLUME_STYLES[id]) drawPlumes(ctx, id, state, frame);
  else if (id.endsWith("/fault-status")) drawFault(ctx, state, frame);
  else if (id === "current/solar-facility/glint") drawGlint(ctx, state, frame);
  else if (id === "current/farmstead/windmill") drawRotor(ctx, state, frame);
  else if (id === "water-waste/stormwater-pump-station/pump-rotation") drawPumpRotors(ctx, state, frame);
  else if (id === "renewable-grid/wind-turbine/rotor") drawWindRotor(ctx, state, frame);
  else if (id === "renewable-grid/battery-storage/charge-indicators") drawIndicators(ctx, state, frame);
  else if (id === "energy/coal/conveyor") drawConveyor(ctx, state, frame);
  else if (id === "current/substation/fault-sparks" || id === "renewable-grid/transmission-tower/fault-effects") drawSparks(ctx, state, frame);
  else if (id === "current/town-hall/flag") drawFlag(ctx, state, frame);
  else if (id === "current/waterfront/waterwheel") drawWheel(ctx, state, frame);
  else if (
    id.endsWith("/ripple")
    || id.endsWith("/basin-water")
    || id === "current/power-plant/water"
    || id === "current/waterfront/water"
    || id === "water-waste/wastewater-treatment/aeration"
    || id === "water-waste/stormwater-pump-station/discharge"
  ) drawRipples(ctx, state, frame);
  else if (id === "elements/marsh/reeds") drawReeds(ctx, state, frame);
  else if (id === "elements/marsh/wildlife") drawWildlife(ctx, state, frame);
  else if (
    id === "current/construction/warning-light"
    || id === "water-waste/stormwater-pump-station/warning-beacon"
    || id === "water-waste/hazardous-waste-facility/warning"
  ) drawWarning(ctx, state, frame);
  else if (
    id === "elements/shore/wave-edge"
    || id === "water-waste/wastewater-treatment/channel-flow"
    || id === "renewable-grid/hydro-powerhouse/gate-water"
    || id === "renewable-grid/hydro-powerhouse/spill"
  ) drawWaveEdge(ctx, state, frame);
  else if (id === "elements/water/foam") drawFoam(ctx, state, frame);
  else if (id === "elements/water/debris") drawDebris(ctx, state, frame);
  else if (id === "elements/boat/wake") drawWake(ctx, state, frame);
}

export function drawMotionOverlay(ctx, id, placement, time, options = {}) {
  const state = options.state || motionOverlayDefaults(id);
  if (!state || !placement) return false;
  const speed = options.speed ?? state.speed ?? 100;
  const opacity = options.opacity ?? state.opacity ?? 100;
  ctx.save();
  configureCanvasImageSmoothing(ctx);
  ctx.globalAlpha *= options.alpha ?? opacity / 100;
  ctx.translate(placement.left, placement.top);
  ctx.scale(placement.scaleX, placement.scaleY);
  drawNativeOverlay(ctx, id, state, time * speed / 100, options.frameOffset || 0);
  ctx.restore();
  return true;
}
