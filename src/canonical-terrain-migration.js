const completed = (state, projectId) => state?.completedProjects?.includes(projectId) || false;

const SURFACE_PROFILES = Object.freeze({
  riverbend: () => ({ road: "baseline", concrete: "baseline" }),
  "harbor-loop": () => ({ road: "baseline", concrete: "baseline" }),
  "delta-reach": state => completed(state, "green-streets")
    ? { road: "green-street", concrete: "permeable" }
    : { road: "flooded", concrete: "flooded" },
  "cedar-junction": state => completed(state, "protected-bike-network")
    ? { road: "green-street", concrete: "permeable" }
    : completed(state, "safe-streets")
      ? { road: "repaired", concrete: "repaired" }
      : { road: "cracked", concrete: "cracked" },
  "tidewater-bay": state => completed(state, "critical-facility-resilience")
    ? { road: "repaired", concrete: "permeable" }
    : completed(state, "pump-resilience")
      ? { road: "repaired", concrete: "repaired" }
      : { road: "flooded", concrete: "flooded" },
  "pine-hollow": state => completed(state, "emergency-services")
    ? { road: "repaired", concrete: "repaired" }
    : { road: "cracked", concrete: "cracked" },
  "sunstone-heights": state => completed(state, "cool-streets")
    ? { road: "green-street", concrete: "permeable" }
    : { road: "cracked", concrete: "cracked" },
  "prairie-fork": state => completed(state, "rural-services")
    ? { road: "repaired", concrete: "repaired" }
    : { road: "cracked", concrete: "cracked" },
});

const TERRAIN_DEFAULTS = Object.freeze({
  grass: Object.freeze({ family: "grass", condition: "baseline" }),
  field: Object.freeze({ family: "field", condition: "bare" }),
  farm: Object.freeze({ family: "field", condition: "growing" }),
  concrete: Object.freeze({ family: "concrete", condition: "baseline" }),
  pavement: Object.freeze({ family: "concrete", condition: "baseline" }),
  road: Object.freeze({ family: "road", condition: "baseline" }),
  soil: Object.freeze({ family: "soil", condition: "bare" }),
  wetland: Object.freeze({ family: "wetland", condition: "degraded" }),
  water: Object.freeze({ family: "river", condition: "clean" }),
  river: Object.freeze({ family: "river", condition: "clean" }),
  shore: Object.freeze({ family: "shore", condition: "rocky" }),
  forest: Object.freeze({ family: "forest-ground", condition: "sparse" }),
  "forest-ground": Object.freeze({ family: "forest-ground", condition: "sparse" }),
});

export const CANONICAL_TERRAIN_SCENARIO_IDS =
  Object.freeze(Object.keys(SURFACE_PROFILES));

export function canonicalTerrainSurfaceProfile(scenarioId, state) {
  const profile = SURFACE_PROFILES[scenarioId];
  if (!profile) {
    throw new RangeError(`Unknown canonical terrain scenario: ${scenarioId}.`);
  }
  return Object.freeze(profile(state));
}

export function migrateCellToCanonicalTerrain(
  scenarioId,
  terrain,
  state,
  currentCell = null,
) {
  const profile = canonicalTerrainSurfaceProfile(scenarioId, state);
  const normalizedTerrain = String(terrain || "");
  if (normalizedTerrain === "road") return { family: "road", condition: profile.road };
  if (normalizedTerrain === "concrete") return { family: "concrete", condition: profile.concrete };
  if (normalizedTerrain === "pavement") {
    return {
      family: "concrete",
      condition: currentCell?.condition || profile.concrete,
    };
  }
  if (currentCell) {
    return {
      family: currentCell.family === "pavement" ? "concrete" : String(currentCell.family),
      condition: String(currentCell.condition),
    };
  }
  const fallback = TERRAIN_DEFAULTS[normalizedTerrain];
  if (!fallback) {
    throw new RangeError(
      `No canonical family mapping exists for terrain ${
        normalizedTerrain || "(empty)"
      }.`,
    );
  }
  return { ...fallback };
}

export function authoredCanonicalTerrainSource(
  scenarioId,
  document,
  state,
  adapter,
) {
  if (!document?.world || !Array.isArray(document.terrain)) {
    throw new TypeError(
      "Authored canonical terrain migration requires a scenario document.",
    );
  }
  if (typeof adapter?.ecologicalCell !== "function") {
    throw new TypeError(
      "Authored canonical terrain migration requires an ecologicalCell adapter.",
    );
  }
  return (x, y) => {
    if (x < 0 || y < 0 || x >= document.world.cols || y >= document.world.rows) return null;
    return migrateCellToCanonicalTerrain(
      scenarioId,
      document.terrain[y][x],
      state,
      adapter.ecologicalCell(document, state, x, y),
    );
  };
}

export function authoredCanonicalTerrainAdapter(scenarioId, adapter) {
  if (typeof adapter?.ecologicalCell !== "function") {
    throw new TypeError(
      "Authored canonical terrain adapter requires an ecologicalCell adapter.",
    );
  }
  canonicalTerrainSurfaceProfile(scenarioId, {});
  return {
    ...adapter,
    ecologicalCell(document, state, x, y) {
      if (
        x < 0
        || y < 0
        || x >= document.world.cols
        || y >= document.world.rows
      ) return null;
      return migrateCellToCanonicalTerrain(
        scenarioId,
        document.terrain[y][x],
        state,
        adapter.ecologicalCell(document, state, x, y),
      );
    },
  };
}
