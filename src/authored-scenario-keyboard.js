import { authoredObjectPlacement } from "./authored-scenario-renderer.js";

const directions = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

const objectPoint = (document, object) => {
  const placement = authoredObjectPlacement(document, object);
  return {
    x: placement.center.x,
    y: placement.baseline - placement.height / 2,
  };
};

export function authoredObjectInDirection(document, objects, currentId, key) {
  const direction = directions[key];
  if (!direction || !objects.length) return null;
  const current = objects.find(object => object.id === currentId);
  if (!current) {
    const ordered = [...objects].sort((left, right) => {
      const a = objectPoint(document, left);
      const b = objectPoint(document, right);
      return a.y - b.y || a.x - b.x || left.id.localeCompare(right.id);
    });
    return key === "ArrowLeft" || key === "ArrowUp" ? ordered.at(-1) : ordered[0];
  }

  const origin = objectPoint(document, current);
  return objects
    .filter(object => object.id !== current.id)
    .map(object => {
      const point = objectPoint(document, object);
      const offsetX = point.x - origin.x;
      const offsetY = point.y - origin.y;
      const forward = offsetX * direction.x + offsetY * direction.y;
      const sideways = Math.abs(offsetX * direction.y - offsetY * direction.x);
      return { object, forward, sideways };
    })
    .filter(candidate => candidate.forward > 1)
    .sort((left, right) =>
      left.forward + left.sideways * 1.75 - (right.forward + right.sideways * 1.75)
      || left.sideways - right.sideways
      || left.object.id.localeCompare(right.object.id))[0]?.object || current;
}
