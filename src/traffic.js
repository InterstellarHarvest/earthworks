export const TRAFFIC_CYCLE_MS = 18000;
export const TRAFFIC_ROUTE_BOUNDS = Object.freeze({ entry: 0.4, exit: 19.6 });

const clamp01 = value => Math.max(0, Math.min(1, value));
const lerp = (from, to, amount) => from + (to - from) * clamp01(amount);
const cycleTime = time => ((time % TRAFFIC_CYCLE_MS) + TRAFFIC_CYCLE_MS) % TRAFFIC_CYCLE_MS;

export function bridgeOpenness(time) {
  const phase = cycleTime(time);
  if (phase < 4000) return 0;
  if (phase < 5000) return (phase - 4000) / 1000;
  if (phase < 8500) return 1;
  if (phase < 9500) return 1 - (phase - 8500) / 1000;
  return 0;
}

export function scheduledTraffic(time) {
  const phase = cycleTime(time);
  let boatY;
  if (phase < 4000) boatY = lerp(TRAFFIC_ROUTE_BOUNDS.entry, 8.6, phase / 4000);
  else if (phase < 5000) boatY = 8.6;
  else if (phase < 8500) boatY = lerp(8.6, 11.4, (phase - 5000) / 3500);
  else boatY = lerp(11.4, TRAFFIC_ROUTE_BOUNDS.exit, (phase - 8500) / 9500);

  let truckX;
  if (phase < 4000) truckX = lerp(TRAFFIC_ROUTE_BOUNDS.entry, 8.1, phase / 4000);
  else if (phase < 9500) truckX = 8.1;
  else truckX = lerp(8.1, TRAFFIC_ROUTE_BOUNDS.exit, (phase - 9500) / 8500);

  // The car uses Riverbend's north-south arterial. Its source sprite faces in
  // the positive-y isometric direction, so it can traverse the whole board
  // without visually reversing or teleporting in the middle of the map.
  const carY = lerp(TRAFFIC_ROUTE_BOUNDS.entry, TRAFFIC_ROUTE_BOUNDS.exit, phase / TRAFFIC_CYCLE_MS);

  return {
    boatY,
    truckX,
    carY,
    bridgeOpenness: bridgeOpenness(time),
    velocities: {
      boat: { dx: 0, dy: phase >= 4000 && phase < 5000 ? 0 : 1 },
      truck: { dx: phase >= 4000 && phase < 9500 ? 0 : 1, dy: 0 },
      car: { dx: 0, dy: 1 },
    },
  };
}

export function isometricSpriteFlipForVelocity({ dx = 0, dy = 0 } = {}) {
  const direction = travelDirectionForVelocity({ dx, dy });
  if (direction === null) return null;
  return direction === "north" || direction === "south";
}

export function travelDirectionForVelocity({ dx = 0, dy = 0 } = {}, stationaryDirection = null) {
  if (dx && dy) throw new RangeError("Riverbend vehicle travel must follow one cardinal grid axis.");
  if (dx > 0) return "east";
  if (dx < 0) return "west";
  if (dy > 0) return "south";
  if (dy < 0) return "north";
  if (stationaryDirection === null) return null;
  if (!["north", "east", "south", "west"].includes(stationaryDirection)) {
    throw new RangeError(`Unknown stationary vehicle direction: ${stationaryDirection}.`);
  }
  return stationaryDirection;
}

export function bridgeLeafSceneY(column, roadRow, riverColumns) {
  if (column === riverColumns[0]) return roadRow + 0.35;
  if (column === riverColumns[1]) return roadRow + 0.65;
  throw new RangeError("Bridge leaf depth requires one of the two river columns.");
}
