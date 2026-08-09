const directions = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

export const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export function riverbendTargetInDirection(targets, currentId, key) {
  const direction = directions[key];
  if (!direction || !targets.length) return null;
  const current = targets.find(target => target.id === currentId);
  if (!current) {
    const ordered = [...targets].sort((left, right) =>
      left.y - right.y || left.x - right.x || left.id.localeCompare(right.id));
    return key === "ArrowLeft" || key === "ArrowUp" ? ordered.at(-1) : ordered[0];
  }

  return targets
    .filter(target => target.id !== current.id)
    .map(target => {
      const offsetX = target.x - current.x;
      const offsetY = target.y - current.y;
      const forward = offsetX * direction.x + offsetY * direction.y;
      const sideways = Math.abs(offsetX * direction.y - offsetY * direction.x);
      return { target, forward, sideways };
    })
    .filter(candidate => candidate.forward > 1)
    .sort((left, right) =>
      left.forward + left.sideways * 1.75 - (right.forward + right.sideways * 1.75)
      || left.sideways - right.sideways
      || left.target.id.localeCompare(right.target.id))[0]?.target || current;
}

export function focusableElements(container) {
  if (!container) return [];
  return [...container.querySelectorAll(FOCUSABLE_SELECTOR)]
    .filter(element =>
      element.tabIndex >= 0
      && !element.hidden
      && !element.closest(".hidden")
      && element.getAttribute("aria-hidden") !== "true");
}

export function containTabFocus(event, container) {
  if (event.key !== "Tab") return false;
  const focusable = focusableElements(container);
  if (!focusable.length) {
    event.preventDefault();
    container?.focus();
    return true;
  }
  const first = focusable[0];
  const last = focusable.at(-1);
  if (event.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
    return true;
  }
  if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
    return true;
  }
  return false;
}

export function moveFocus(items, current, key) {
  if (!items.length) return null;
  const index = Math.max(0, items.indexOf(current));
  if (key === "Home") return items[0];
  if (key === "End") return items.at(-1);
  if (key === "ArrowRight" || key === "ArrowDown") return items[(index + 1) % items.length];
  if (key === "ArrowLeft" || key === "ArrowUp") return items[(index - 1 + items.length) % items.length];
  return null;
}
