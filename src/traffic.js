export const TRAFFIC_CYCLE_MS = 18000;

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
  if (phase < 4000) boatY = lerp(-0.6, 8.6, phase / 4000);
  else if (phase < 5000) boatY = 8.6;
  else if (phase < 8500) boatY = lerp(8.6, 11.4, (phase - 5000) / 3500);
  else boatY = lerp(11.4, 20.6, (phase - 8500) / 9500);

  let truckX;
  if (phase < 4000) truckX = lerp(-0.6, 8.1, phase / 4000);
  else if (phase < 9500) truckX = 8.1;
  else truckX = lerp(8.1, 20.6, (phase - 9500) / 8500);

  // The car uses Riverbend's north-south arterial. Its source sprite faces in
  // the positive-y isometric direction, so it can traverse the whole board
  // without visually reversing or teleporting in the middle of the map.
  const carY = lerp(-0.6, 20.6, phase / TRAFFIC_CYCLE_MS);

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
  if (dx > 0 && dy === 0) return true;
  if (dy > 0 && dx === 0) return false;
  if (dx === 0 && dy === 0) return null;
  throw new RangeError("Riverbend vehicle art supports only positive-x or positive-y isometric travel.");
}

export function bridgeLeafSceneY(column, roadRow, riverColumns) {
  if (column === riverColumns[0]) return roadRow + 0.35;
  if (column === riverColumns[1]) return roadRow + 0.65;
  throw new RangeError("Bridge leaf depth requires one of the two river columns.");
}
