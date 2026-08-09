import {
  sunstoneProjectComplete,
  sunstoneStructuralStateRequest,
} from "./sunstone-heights-simulation.js";

export function sunstoneEcologicalCell(document, state, x, y) {
  if (x < 0 || y < 0 || x >= document.world.cols || y >= document.world.rows) return null;
  const terrain = document.terrain[y][x];
  if (terrain === "forest") {
    return {
      family: "forest-ground",
      condition: sunstoneProjectComplete(state, "urban-canopy") ? "healthy" : "sparse",
    };
  }
  if (terrain === "pavement") {
    return {
      family: "pavement",
      condition: sunstoneProjectComplete(state, "cool-streets") ? "permeable" : "cracked",
    };
  }
  return null;
}

export const sunstoneHeightsRuntimeAdapter = {
  ecologicalCell: sunstoneEcologicalCell,
  structuralStateRequest: sunstoneStructuralStateRequest,
  hudSummary: state =>
    `${Math.round(state.metrics.heatExposure)}% heat · ${Math.round(state.metrics.coolingAccess)}% cooling`,
};
