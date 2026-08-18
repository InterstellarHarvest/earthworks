const DIRECTIONS = Object.freeze([
  Object.freeze({ id: "n", dx: 0, dy: -1, bit: 1 }),
  Object.freeze({ id: "e", dx: 1, dy: 0, bit: 2 }),
  Object.freeze({ id: "s", dx: 0, dy: 1, bit: 4 }),
  Object.freeze({ id: "w", dx: -1, dy: 0, bit: 8 }),
]);

const OPPOSITE = Object.freeze({ n: "s", e: "w", s: "n", w: "e" });

export const ROAD_TOPOLOGY_BY_MASK = Object.freeze({
  3: "corner-ne",
  5: "straight-ns",
  6: "corner-es",
  7: "t-nes",
  9: "corner-wn",
  10: "straight-ew",
  11: "t-wne",
  12: "corner-sw",
  13: "t-swn",
  14: "t-esw",
  15: "cross-nesw",
});

export const ROAD_TOPOLOGIES = Object.freeze(Object.values(ROAD_TOPOLOGY_BY_MASK));

export function roadTopologyForConnections(connections) {
  const normalized = new Set([...connections].map(value => String(value).trim().toLowerCase()));
  const unknown = [...normalized].filter(direction => !DIRECTIONS.some(item => item.id === direction));
  if (unknown.length) throw new RangeError(`Unknown road edge direction(s): ${unknown.join(", ")}.`);
  const mask = DIRECTIONS.reduce((value, direction) =>
    normalized.has(direction.id) ? value | direction.bit : value, 0);
  const topology = ROAD_TOPOLOGY_BY_MASK[mask];
  if (!topology) {
    throw new RangeError(
      `Road cells require 2–4 connected edges; received ${normalized.size} (${[...normalized].join(", ") || "none"}).`,
    );
  }
  return topology;
}

export function roadConnectionsAt(x, y, options) {
  const { cols, rows, isRoad, continueThroughLegacyEndpoint = false } = options;
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1) {
    throw new TypeError("Road topology requires positive integer grid dimensions.");
  }
  if (typeof isRoad !== "function") throw new TypeError("Road topology requires an isRoad(x, y) function.");
  if (!isRoad(x, y)) return [];
  const connected = DIRECTIONS.filter(({ dx, dy }) => {
    const nx = x + dx;
    const ny = y + dy;
    return nx < 0 || ny < 0 || nx >= cols || ny >= rows || isRoad(nx, ny);
  }).map(direction => direction.id);
  if (connected.length === 1 && continueThroughLegacyEndpoint) {
    connected.push(OPPOSITE[connected[0]]);
  }
  return connected;
}

export function roadTopologyAt(x, y, options) {
  return roadTopologyForConnections(roadConnectionsAt(x, y, options));
}

export function roadTopologyForTerrain(terrain, x, y, options = {}) {
  const rows = terrain.length;
  const cols = terrain.reduce((maximum, row) => Math.max(maximum, row?.length || 0), 0);
  return roadTopologyAt(x, y, {
    cols,
    rows,
    isRoad: (cellX, cellY) => terrain[cellY]?.[cellX] === "road",
    ...options,
  });
}
