import {
  tidewaterProjectComplete,
  tidewaterStructuralStateRequest,
} from "./tidewater-bay-simulation.js";

export function tidewaterEcologicalCell(document, state, x, y) {
  if (x < 0 || y < 0 || x >= document.world.cols || y >= document.world.rows) return null;
  const terrain = document.terrain[y][x];
  if (terrain === "water") {
    const condition = state.metrics.waterSecurity < 50
      ? "low-water"
      : state.metrics.waterQuality >= 72 ? "clean" : "polluted";
    return { family: "river", condition };
  }
  if (terrain === "shore") {
    return {
      family: "shore",
      condition: tidewaterProjectComplete(state, "living-shoreline") ? "living-shore-restored" : "eroded",
    };
  }
  if (terrain === "wetland") {
    return {
      family: "wetland",
      condition: tidewaterProjectComplete(state, "wetland-restoration") ? "restored" : "degraded",
    };
  }
  if (terrain === "soil") {
    return {
      family: "soil",
      condition: tidewaterProjectComplete(state, "hazardous-remediation") ? "remediated" : "contaminated",
    };
  }
  if (terrain === "field") {
    return {
      family: "field",
      condition: tidewaterProjectComplete(state, "greenhouse-efficiency") ? "growing" : "drought",
    };
  }
  if (terrain === "pavement") {
    const condition = tidewaterProjectComplete(state, "critical-facility-resilience")
      ? "permeable"
      : tidewaterProjectComplete(state, "pump-resilience") ? "repaired" : "flooded";
    return { family: "pavement", condition };
  }
  return null;
}

export const tidewaterBayRuntimeAdapter = {
  ecologicalCell: tidewaterEcologicalCell,
  structuralStateRequest: tidewaterStructuralStateRequest,
  hudSummary: state =>
    `${Math.round(state.metrics.waterSecurity)}% security · ${Math.round(state.metrics.waterQuality)}% quality`,
};
