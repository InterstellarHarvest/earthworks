import {
  pineProjectComplete,
  pineStructuralStateRequest,
} from "./pine-hollow-simulation.js";

export function pineEcologicalCell(document, state, x, y) {
  if (x < 0 || y < 0 || x >= document.world.cols || y >= document.world.rows) return null;
  const terrain = document.terrain[y][x];
  if (terrain === "forest") {
    const restored = pineProjectComplete(state, "forest-restoration");
    return {
      family: "forest-ground",
      condition: restored ? (x <= 3 ? "regrowing" : "healthy") : (x <= 3 ? "burned" : "damaged"),
    };
  }
  if (terrain === "water") {
    return {
      family: "river",
      condition: state.metrics.waterQuality >= 72 ? "clean" : "polluted",
    };
  }
  if (terrain === "soil") {
    return {
      family: "soil",
      condition: pineProjectComplete(state, "slope-stabilization") ? "remediated" : "bare",
    };
  }
  if (terrain === "field") {
    return {
      family: "field",
      condition: pineProjectComplete(state, "farm-soil-conservation") ? "growing" : "drought",
    };
  }
  if (terrain === "pavement") {
    return {
      family: "pavement",
      condition: pineProjectComplete(state, "emergency-services") ? "repaired" : "cracked",
    };
  }
  return null;
}

export const pineHollowRuntimeAdapter = {
  ecologicalCell: pineEcologicalCell,
  structuralStateRequest: pineStructuralStateRequest,
  hudSummary: state =>
    `${Math.round(state.metrics.wildfireRisk)}% fire risk · ${Math.round(state.metrics.watershedHealth)}% watershed`,
};
