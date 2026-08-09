import { WORLD, terrainKind } from "./data.js";
import { ProductionAssetRuntimeCore } from "./production-asset-runtime-core.js";

const completed = (state, project) => state?.completedProjects?.includes(project) || false;

export function riverbendEcologicalCell(x, y, state) {
  const kind = terrainKind(x, y);
  if (kind === "water") {
    const river = state?.metrics?.river ?? 0;
    const nutrients = state?.metrics?.nutrients ?? 100;
    const condition = river >= 70 && nutrients <= 45
      ? "clean"
      : nutrients >= 72
        ? "algae"
        : "polluted";
    return { family: "river", condition };
  }
  if (kind === "wetland") {
    return {
      family: "wetland",
      condition: completed(state, "wetlandRestoration") ? "restored" : "degraded",
    };
  }
  if (kind === "farm") {
    return {
      family: "field",
      condition: completed(state, "precisionFarm") ? "mature" : "growing",
    };
  }
  if (kind === "concrete") return { family: "concrete", condition: "baseline" };
  if (kind === "road") return { family: "road", condition: "baseline" };
  if (kind === "soil") return { family: "soil", condition: "bare" };
  return { family: "grass", condition: "baseline" };
}

export class ProductionAssetRuntime extends ProductionAssetRuntimeCore {
  constructor(options = {}) {
    super({
      ...options,
      ecologicalSource: options.ecologicalSource || riverbendEcologicalCell,
      ecologicalDimensions: options.ecologicalDimensions || WORLD,
    });
  }
}

export const productionAssetRuntime = new ProductionAssetRuntime();

export const loadProductionAssetRuntime = options => productionAssetRuntime.load(options);

export const drawRiverbendEcologicalTile = (context, x, y, state, center, time = 0) =>
  productionAssetRuntime.drawTerrainAsset(
    context,
    productionAssetRuntime.requestTerrainAsset(
      riverbendEcologicalCell(x, y, state).family,
      riverbendEcologicalCell(x, y, state).condition,
      { seed: `riverbend:${x}:${y}` },
    ),
    center,
    WORLD,
  );

export const requestRuntimeFutureAsset = (familyId, request) =>
  productionAssetRuntime.requestFutureAsset(familyId, request);
