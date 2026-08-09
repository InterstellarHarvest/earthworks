import {
  cedarProjectComplete,
  cedarStructuralStateRequest,
} from "./cedar-junction-simulation.js";

export function cedarEcologicalCell(document, state, x, y) {
  if (x < 0 || y < 0 || x >= document.world.cols || y >= document.world.rows) return null;
  if (document.terrain[y][x] !== "pavement") return null;
  const condition = cedarProjectComplete(state, "protected-bike-network")
    ? "permeable"
    : cedarProjectComplete(state, "safe-streets")
      ? "repaired"
      : "cracked";
  return { family: "pavement", condition };
}

export const cedarJunctionRuntimeAdapter = {
  ecologicalCell: cedarEcologicalCell,
  structuralStateRequest: cedarStructuralStateRequest,
  hudSummary: state =>
    `${Math.round(state.metrics.transportEmissions)}% emissions · ${Math.round(state.metrics.access)}% access`,
};
