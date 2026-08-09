import {
  deltaProjectComplete,
  deltaStructuralStateRequest,
} from "./delta-reach-simulation.js";

export function deltaEcologicalCell(document, state, x, y) {
  if (x < 0 || y < 0 || x >= document.world.cols || y >= document.world.rows) return null;
  const terrain = document.terrain[y][x];
  if (terrain === "water") {
    return {
      family: "river",
      condition: state.metrics.floodRisk <= 35 ? "clean" : "flooded",
    };
  }
  if (terrain === "shore") {
    return {
      family: "shore",
      condition: deltaProjectComplete(state, "living-shoreline") ? "living-shore-restored" : "eroded",
    };
  }
  if (terrain === "wetland") {
    return {
      family: "wetland",
      condition: deltaProjectComplete(state, "wetland-reconnection") ? "restored" : "degraded",
    };
  }
  if (terrain === "forest") {
    return {
      family: "forest-ground",
      condition: deltaProjectComplete(state, "forest-watershed") ? "regrowing" : "damaged",
    };
  }
  if (terrain === "pavement") {
    return {
      family: "pavement",
      condition: deltaProjectComplete(state, "green-streets") ? "permeable" : "flooded",
    };
  }
  return null;
}

export const deltaReachRuntimeAdapter = {
  ecologicalCell: deltaEcologicalCell,
  structuralStateRequest: deltaStructuralStateRequest,
  hudSummary: state =>
    `${Math.round(state.metrics.floodRisk)}% flood risk · ${Math.round(state.metrics.habitat)}% habitat`,
};
