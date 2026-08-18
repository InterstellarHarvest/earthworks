import { buildingOrientationIssues } from "./building-orientation.js";

const clone = value => globalThis.structuredClone
  ? globalThis.structuredClone(value)
  : JSON.parse(JSON.stringify(value));

const cellKey = ({ x, y }) => `${x},${y}`;
const cardinalNeighbors = ({ x, y }) => [
  { x: x - 1, y },
  { x: x + 1, y },
  { x, y: y - 1 },
  { x, y: y + 1 },
];
const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

function assertSession(session) {
  if (!session?.document) throw new TypeError("Scenario authoring requires a session with a document.");
}

function assertEnabled(session) {
  assertSession(session);
  if (!session.devMode) throw new Error("Scenario authoring is disabled. Enable dev mode explicitly before editing.");
}

function assertCell(document, cell) {
  if (!Number.isInteger(cell?.x) || !Number.isInteger(cell?.y)) throw new TypeError("Map cells require integer x and y.");
  if (cell.x < 0 || cell.y < 0 || cell.x >= document.world.cols || cell.y >= document.world.rows) {
    throw new RangeError(`Cell ${cell.x},${cell.y} is outside the scenario map.`);
  }
}

function withRevision(session, document) {
  return { ...session, revision: session.revision + 1, document };
}

export function createScenarioAuthoringSession(document) {
  const errors = validateScenarioDocument(document);
  if (errors.length) throw new Error(`Invalid scenario document:\n${errors.join("\n")}`);
  return {
    devMode: false,
    revision: 0,
    document: clone(document),
  };
}

export function setScenarioDevMode(session, enabled) {
  assertSession(session);
  return { ...session, devMode: enabled === true };
}

export function scenarioTerrainAt(document, x, y) {
  if (x < 0 || y < 0 || x >= document.world.cols || y >= document.world.rows) return null;
  return document.terrain[y][x];
}

export function scenarioObjectFootprint(object) {
  const width = object.w || 1;
  const height = object.h || 1;
  return Array.from({ length: width }, (_, dx) =>
    Array.from({ length: height }, (_, dy) => ({ x: object.x + dx, y: object.y + dy })),
  ).flat();
}

export function scenarioPlacementIssues(document, objectOrId) {
  const object = typeof objectOrId === "string"
    ? document.objects.find(item => item.id === objectOrId)
    : objectOrId;
  if (!object) return ["The scenario object does not exist."];
  const issues = [];
  const cells = scenarioObjectFootprint(object);
  const outOfBounds = cells.some(cell =>
    cell.x < 0 || cell.y < 0 || cell.x >= document.world.cols || cell.y >= document.world.rows);
  if (outOfBounds) return ["The footprint extends beyond the map."];

  const rule = document.placementRules?.[object.kind];
  if (!rule) issues.push(`No placement rule exists for ${object.kind}.`);
  if (rule?.on && cells.some(cell => !rule.on.includes(scenarioTerrainAt(document, cell.x, cell.y)))) {
    issues.push(`${object.name || object.id} requires ${rule.on.join(" or ")} terrain.`);
  }
  const neighbors = cardinalNeighborsOf(cells);
  for (const required of rule?.beside || []) {
    if (!neighbors.some(cell => scenarioTerrainAt(document, cell.x, cell.y) === required)) {
      issues.push(`${object.name || object.id} must be beside ${required}.`);
    }
  }
  for (const required of rule?.near || []) {
    const candidates = [];
    for (let y = 0; y < document.world.rows; y += 1) {
      for (let x = 0; x < document.world.cols; x += 1) {
        if (scenarioTerrainAt(document, x, y) === required.terrain) candidates.push({ x, y });
      }
    }
    if (!cells.some(cell => candidates.some(candidate => distance(cell, candidate) <= required.distance))) {
      issues.push(`${object.name || object.id} must be within ${required.distance} tiles of ${required.terrain}.`);
    }
  }

  const occupied = new Set(cells.map(cellKey));
  for (const other of document.objects) {
    if (other.id === object.id) continue;
    if (scenarioObjectFootprint(other).some(cell => occupied.has(cellKey(cell)))) {
      issues.push(`${object.name || object.id} overlaps ${other.name || other.id}.`);
    }
  }
  if (rule?.clearance) {
    const buffered = expandedFootprint(cells, rule.clearance);
    for (const other of document.objects) {
      if (other.id === object.id) continue;
      if (scenarioObjectFootprint(other).some(cell => buffered.has(cellKey(cell)))) {
        issues.push(`${object.name || object.id} needs ${rule.clearance} tile of operating clearance.`);
        break;
      }
    }
  }
  return [...new Set(issues)];
}

function cardinalNeighborsOf(cells) {
  const occupied = new Set(cells.map(cellKey));
  const result = new Map();
  for (const cell of cells) {
    for (const neighbor of cardinalNeighbors(cell)) {
      if (!occupied.has(cellKey(neighbor))) result.set(cellKey(neighbor), neighbor);
    }
  }
  return [...result.values()];
}

function expandedFootprint(cells, amount) {
  const result = new Set();
  for (const cell of cells) {
    for (let dx = -amount; dx <= amount; dx += 1) {
      for (let dy = -amount; dy <= amount; dy += 1) result.add(cellKey({ x: cell.x + dx, y: cell.y + dy }));
    }
  }
  return result;
}

export function moveScenarioObject(session, objectId, position, options = {}) {
  assertEnabled(session);
  if (!Number.isInteger(position?.x) || !Number.isInteger(position?.y)) {
    throw new TypeError("Object positions require integer x and y.");
  }
  const document = clone(session.document);
  const object = document.objects.find(item => item.id === objectId);
  if (!object) throw new RangeError(`Unknown scenario object: ${objectId}.`);
  object.x = position.x;
  object.y = position.y;
  const issues = scenarioPlacementIssues(document, object);
  if (issues.length && !options.allowInvalid) throw new Error(issues.join(" "));
  return withRevision(session, document);
}

export function paintScenarioTerrain(session, cells, terrain) {
  assertEnabled(session);
  if (!String(terrain || "").trim()) throw new TypeError("Terrain paint requires a terrain id.");
  const document = clone(session.document);
  for (const cell of cells) {
    assertCell(document, cell);
    document.terrain[cell.y][cell.x] = terrain;
  }
  return withRevision(session, document);
}

export function paintScenarioRegion(session, regionId, cells, options = {}) {
  assertEnabled(session);
  const mode = options.mode || "add";
  if (!["add", "remove", "replace"].includes(mode)) throw new RangeError(`Unsupported region paint mode: ${mode}.`);
  const document = clone(session.document);
  for (const cell of cells) assertCell(document, cell);
  let region = document.regions.find(item => item.id === regionId);
  if (!region) {
    if (!options.create) throw new RangeError(`Unknown scenario region: ${regionId}.`);
    region = {
      id: regionId,
      kind: options.kind || "custom",
      name: options.name || regionId,
      cells: [],
      description: options.description || "",
    };
    document.regions.push(region);
  }
  const selected = new Map((mode === "replace" ? [] : region.cells).map(cell => [cellKey(cell), cell]));
  for (const cell of cells) {
    if (mode === "remove") selected.delete(cellKey(cell));
    else selected.set(cellKey(cell), { x: cell.x, y: cell.y });
  }
  region.cells = [...selected.values()].sort((a, b) => a.y - b.y || a.x - b.x);
  if (options.exclusive !== false && mode !== "remove") {
    const claimed = new Set(cells.map(cellKey));
    for (const other of document.regions) {
      if (other.id !== region.id) other.cells = other.cells.filter(cell => !claimed.has(cellKey(cell)));
    }
  }
  return withRevision(session, document);
}

export function forceScenarioAssetState(session, objectId, state) {
  assertEnabled(session);
  if (!session.document.objects.some(object => object.id === objectId)) {
    throw new RangeError(`Unknown scenario object: ${objectId}.`);
  }
  const document = clone(session.document);
  document.assetStateOverrides ||= {};
  if (state === null || state === undefined || state === "") delete document.assetStateOverrides[objectId];
  else document.assetStateOverrides[objectId] = String(state);
  return withRevision(session, document);
}

const SIMULATION_CONTROL_KEYS = new Set([
  "date",
  "day",
  "speed",
  "funds",
  "plantMode",
  "activeProjects",
  "completedProjects",
  "metrics",
  "flags",
]);

export function setScenarioSimulationControls(session, patch) {
  assertEnabled(session);
  const unknown = Object.keys(patch || {}).filter(key => !SIMULATION_CONTROL_KEYS.has(key));
  if (unknown.length) throw new RangeError(`Unsupported simulation controls: ${unknown.join(", ")}.`);
  const document = clone(session.document);
  document.initialSimulation ||= {};
  for (const [key, value] of Object.entries(patch || {})) {
    if ((key === "metrics" || key === "flags") && value && typeof value === "object") {
      document.initialSimulation[key] = { ...(document.initialSimulation[key] || {}), ...clone(value) };
    } else {
      document.initialSimulation[key] = clone(value);
    }
  }
  return withRevision(session, document);
}

export function validateScenarioDocument(document) {
  const errors = [];
  if (!document || typeof document !== "object") return ["Scenario document must be an object."];
  const { cols, rows } = document.world || {};
  if (!Number.isInteger(cols) || cols <= 0 || !Number.isInteger(rows) || rows <= 0) {
    errors.push("World rows and columns must be positive integers.");
    return errors;
  }
  if (!Array.isArray(document.terrain) || document.terrain.length !== rows) {
    errors.push(`Terrain must contain ${rows} rows.`);
  } else {
    for (let y = 0; y < rows; y += 1) {
      if (!Array.isArray(document.terrain[y]) || document.terrain[y].length !== cols) {
        errors.push(`Terrain row ${y} must contain ${cols} cells.`);
      } else if (document.terrain[y].some(value => !String(value || "").trim())) {
        errors.push(`Terrain row ${y} contains an empty terrain id.`);
      }
    }
  }

  const objectIds = new Set();
  for (const object of document.objects || []) {
    if (!object.id) errors.push("A scenario object is missing its id.");
    else if (objectIds.has(object.id)) errors.push(`Duplicate scenario object id: ${object.id}.`);
    objectIds.add(object.id);
    if (!Number.isInteger(object.x) || !Number.isInteger(object.y)) errors.push(`${object.id} requires integer coordinates.`);
    errors.push(...buildingOrientationIssues(object));
  }

  const regionIds = new Set();
  for (const region of document.regions || []) {
    if (!region.id) errors.push("A region is missing its id.");
    else if (regionIds.has(region.id)) errors.push(`Duplicate region id: ${region.id}.`);
    regionIds.add(region.id);
    const seenCells = new Set();
    for (const cell of region.cells || []) {
      if (!Number.isInteger(cell.x) || !Number.isInteger(cell.y)
        || cell.x < 0 || cell.y < 0 || cell.x >= cols || cell.y >= rows) {
        errors.push(`${region.id} contains an invalid cell.`);
      } else if (seenCells.has(cellKey(cell))) {
        errors.push(`${region.id} repeats cell ${cellKey(cell)}.`);
      }
      seenCells.add(cellKey(cell));
    }
  }
  for (const objectId of Object.keys(document.assetStateOverrides || {})) {
    if (!objectIds.has(objectId)) errors.push(`Asset-state override targets unknown object ${objectId}.`);
  }
  return errors;
}

function stableObject(value) {
  if (Array.isArray(value)) return value.map(stableObject);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, stableObject(value[key])]));
}

export function exportScenarioDocument(sessionOrDocument) {
  const document = sessionOrDocument?.document || sessionOrDocument;
  const errors = validateScenarioDocument(document);
  if (errors.length) throw new Error(`Cannot export invalid scenario:\n${errors.join("\n")}`);
  return `${JSON.stringify(stableObject(document), null, 2)}\n`;
}

export function parseScenarioDocument(source) {
  const document = JSON.parse(source);
  const errors = validateScenarioDocument(document);
  if (errors.length) throw new Error(`Invalid scenario document:\n${errors.join("\n")}`);
  return document;
}
