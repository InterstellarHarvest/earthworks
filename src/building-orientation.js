export const BUILDING_ORIENTATION_MODE = "road-facing";

export const BUILDING_GRID_EDGES = Object.freeze([
  "north",
  "east",
  "south",
  "west",
]);

const edgeOffsets = Object.freeze({
  north: [0, -1],
  east: [1, 0],
  south: [0, 1],
  west: [-1, 0],
});

export function buildingSpriteFlipX(object) {
  return object?.orientation?.mirrorX === true;
}

export function buildingOrientationIssues(object) {
  const orientation = object?.orientation;
  if (orientation === undefined) return [];
  if (!orientation || typeof orientation !== "object" || Array.isArray(orientation)) {
    return [`${object?.id || "Building"} orientation must be an object.`];
  }
  const issues = [];
  if (orientation.mode !== BUILDING_ORIENTATION_MODE) {
    issues.push(`${object?.id || "Building"} orientation mode must be ${BUILDING_ORIENTATION_MODE}.`);
  }
  if (!BUILDING_GRID_EDGES.includes(orientation.roadEdge)) {
    issues.push(`${object?.id || "Building"} orientation requires a north, east, south, or west roadEdge.`);
  }
  if (typeof orientation.mirrorX !== "boolean") {
    issues.push(`${object?.id || "Building"} orientation mirrorX must be boolean.`);
  }
  return issues;
}

export function buildingAdjacentTerrainEdges(document, object, terrainIds = ["road"]) {
  const matches = new Set(terrainIds);
  const width = object.w || 1;
  const height = object.h || 1;
  const edges = [];
  const cellsByEdge = {
    north: Array.from({ length: width }, (_, offset) => [object.x + offset, object.y - 1]),
    east: Array.from({ length: height }, (_, offset) => [object.x + width, object.y + offset]),
    south: Array.from({ length: width }, (_, offset) => [object.x + offset, object.y + height]),
    west: Array.from({ length: height }, (_, offset) => [object.x - 1, object.y + offset]),
  };
  for (const edge of BUILDING_GRID_EDGES) {
    if (cellsByEdge[edge].some(([x, y]) => matches.has(document.terrain[y]?.[x]))) edges.push(edge);
  }
  return edges;
}

// Horizontal mirroring swaps the two screen-facing isometric sides. A layout
// generator supplies the baseline and mirrored entrance edges for a particular
// sprite family; this helper chooses only between those approved presentations.
// It deliberately returns null when neither presentation can face an adjacent
// road, rather than pretending that horizontal mirroring is a four-way rotation.
export function resolveRoadFacingOrientation(
  document,
  object,
  { baselineEdge, mirroredEdge, preferredEdges = [] },
) {
  if (!BUILDING_GRID_EDGES.includes(baselineEdge) || !BUILDING_GRID_EDGES.includes(mirroredEdge)) {
    throw new TypeError("Road-facing resolution requires valid baselineEdge and mirroredEdge values.");
  }
  const roadEdges = buildingAdjacentTerrainEdges(document, object);
  const candidates = [...new Set([...preferredEdges, ...roadEdges])];
  const roadEdge = candidates.find(edge =>
    roadEdges.includes(edge) && (edge === baselineEdge || edge === mirroredEdge));
  if (!roadEdge) return null;
  return {
    mode: BUILDING_ORIENTATION_MODE,
    roadEdge,
    mirrorX: roadEdge === mirroredEdge,
  };
}

export function roadFacingOrientation(roadEdge, mirrorX) {
  return {
    mode: BUILDING_ORIENTATION_MODE,
    roadEdge,
    mirrorX: mirrorX === true,
  };
}
