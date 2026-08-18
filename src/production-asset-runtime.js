import { WORLD, isRoadCell, terrainKind } from "./data.js";
import { ProductionAssetRuntimeCore } from "./production-asset-runtime-core.js";
import { roadTopologyAt } from "./road-topology.js";

const completed = (state, project) => state?.completedProjects?.includes(project) || false;

export const riverbendRoadTopology = (x, y) => roadTopologyAt(x, y, {
  cols: WORLD.cols,
  rows: WORLD.rows,
  isRoad: isRoadCell,
  // Riverbend predates the no-dead-end authoring rule. Its few access spurs
  // visually continue through the opposite edge until the map is migrated.
  continueThroughLegacyEndpoint: true,
});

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
  if (kind === "road") {
    return {
      family: "road",
      condition: "baseline",
      geometryVariantId: riverbendRoadTopology(x, y),
    };
  }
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

export const drawRiverbendEcologicalTile = (context, x, y, state, center, time = 0, options = {}) => {
  const cell = riverbendEcologicalCell(x, y, state);
  return productionAssetRuntime.drawTerrainAsset(
    context,
    productionAssetRuntime.requestTerrainAsset(cell.family, cell.condition, {
      seed: `riverbend:${x}:${y}`,
      geometryVariantId: cell.geometryVariantId,
    }),
    center,
    WORLD,
    options,
  );
};

export const requestRuntimeFutureAsset = (familyId, request) =>
  productionAssetRuntime.requestFutureAsset(familyId, request);
