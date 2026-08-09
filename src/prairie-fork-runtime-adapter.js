import {
  prairieProjectComplete,
  prairieStructuralStateRequest,
} from "./prairie-fork-simulation.js";

export function prairieEcologicalCell(document, state, x, y) {
  if (x < 0 || y < 0 || x >= document.world.cols || y >= document.world.rows) return null;
  const terrain = document.terrain[y][x];
  if (terrain === "water") {
    return {
      family: "river",
      condition: state.metrics.waterQuality >= 72 ? "clean" : "algae",
    };
  }
  if (terrain === "shore") {
    return {
      family: "shore",
      condition: prairieProjectComplete(state, "riparian-buffers") ? "living-shore-restored" : "eroded",
    };
  }
  if (terrain === "wetland") {
    return {
      family: "wetland",
      condition: prairieProjectComplete(state, "wetland-restoration") ? "restored" : "degraded",
    };
  }
  if (terrain === "field") {
    return {
      family: "field",
      condition: prairieProjectComplete(state, "cover-crops") ? "growing" : "bare",
    };
  }
  if (terrain === "soil") {
    const remediated = x <= 3
      ? prairieProjectComplete(state, "cover-crops")
      : prairieProjectComplete(state, "pesticide-remediation");
    return {
      family: "soil",
      condition: remediated ? "remediated" : x <= 3 ? "bare" : "contaminated",
    };
  }
  if (terrain === "pavement") {
    return {
      family: "pavement",
      condition: prairieProjectComplete(state, "rural-services") ? "repaired" : "cracked",
    };
  }
  return null;
}

export const prairieForkRuntimeAdapter = {
  ecologicalCell: prairieEcologicalCell,
  structuralStateRequest: prairieStructuralStateRequest,
  hudSummary: state =>
    `${Math.round(state.metrics.nutrientPollution)}% nutrients · ${Math.round(state.metrics.farmViability)}% farms`,
};
