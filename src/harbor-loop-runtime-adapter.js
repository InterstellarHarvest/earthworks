import {
  harborProjectComplete,
  harborStructuralStateRequest,
} from "./harbor-loop-simulation.js";

export function harborEcologicalCell(document, state, x, y) {
  if (x < 0 || y < 0 || x >= document.world.cols || y >= document.world.rows) return null;
  const terrain = document.terrain[y][x];
  if (terrain === "water") {
    return {
      family: "river",
      condition: state.metrics.canalHealth >= 72 ? "clean" : state.metrics.canalHealth < 48 ? "polluted" : "algae",
    };
  }
  if (terrain === "wetland") {
    return {
      family: "wetland",
      condition: harborProjectComplete(state, "wetland-restoration") ? "restored" : "degraded",
    };
  }
  if (terrain === "field") return { family: "field", condition: "growing" };
  if (terrain === "soil") {
    return {
      family: "soil",
      condition: harborProjectComplete(state, "landfill-transition") ? "remediated" : "contaminated",
    };
  }
  return null;
}

export const harborLoopRuntimeAdapter = {
  ecologicalCell: harborEcologicalCell,
  structuralStateRequest: harborStructuralStateRequest,
  hudSummary: state =>
    `${Math.round(state.metrics.wasteDiversion)}% diversion · ${Math.round(state.metrics.canalHealth)}% canal`,
};
