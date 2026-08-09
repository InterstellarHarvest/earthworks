import {
  CEDAR_PROJECTS,
  advanceCedarDay,
  canStartCedarProject,
  cedarGoals,
  initialCedarJunctionState,
  startCedarProject,
} from "./cedar-junction-simulation.js";
import { cedarJunctionRuntimeAdapter } from "./cedar-junction-runtime-adapter.js";
import {
  DELTA_PROJECTS,
  advanceDeltaDay,
  canStartDeltaProject,
  deltaGoals,
  initialDeltaReachState,
  startDeltaProject,
} from "./delta-reach-simulation.js";
import { deltaReachRuntimeAdapter } from "./delta-reach-runtime-adapter.js";
import {
  HARBOR_PROJECTS,
  advanceHarborDay,
  canStartHarborProject,
  harborGoals,
  initialHarborLoopState,
  startHarborProject,
} from "./harbor-loop-simulation.js";
import { harborLoopRuntimeAdapter } from "./harbor-loop-runtime-adapter.js";
import {
  PINE_PROJECTS,
  advancePineDay,
  canStartPineProject,
  pineGoals,
  initialPineHollowState,
  startPineProject,
} from "./pine-hollow-simulation.js";
import { pineHollowRuntimeAdapter } from "./pine-hollow-runtime-adapter.js";
import {
  PRAIRIE_PROJECTS,
  advancePrairieDay,
  canStartPrairieProject,
  initialPrairieForkState,
  prairieGoals,
  startPrairieProject,
} from "./prairie-fork-simulation.js";
import { prairieForkRuntimeAdapter } from "./prairie-fork-runtime-adapter.js";
import {
  SUNSTONE_PROJECTS,
  advanceSunstoneDay,
  canStartSunstoneProject,
  initialSunstoneHeightsState,
  startSunstoneProject,
  sunstoneGoals,
} from "./sunstone-heights-simulation.js";
import { sunstoneHeightsRuntimeAdapter } from "./sunstone-heights-runtime-adapter.js";
import {
  TIDEWATER_PROJECTS,
  advanceTidewaterDay,
  canStartTidewaterProject,
  initialTidewaterBayState,
  startTidewaterProject,
  tidewaterGoals,
} from "./tidewater-bay-simulation.js";
import { tidewaterBayRuntimeAdapter } from "./tidewater-bay-runtime-adapter.js";
import { authoredCanonicalTerrainAdapter } from "./canonical-terrain-migration.js";

const startProjects = (state, ids, start) => {
  for (const id of ids) start(state, id);
};

function advanceUntil(state, advance, predicate, label, maximumDays = 500) {
  let steps = 0;
  while (!predicate(state) && !state.flags.failed && steps < maximumDays) {
    advance(state);
    steps += 1;
  }
  if (state.flags.failed) throw new Error(`${label} recovery entered a failed state.`);
  if (!predicate(state)) throw new Error(`${label} recovery exceeded ${maximumDays} days.`);
}

const definitions = {
  "harbor-loop": {
    name: "Harbor Loop",
    focus: "Circular economy",
    documentPath: "./assets/scenarios/contracts/harbor-loop-authoring.json",
    adapter: harborLoopRuntimeAdapter,
    initialState: initialHarborLoopState,
    projects: HARBOR_PROJECTS,
    canStartProject: canStartHarborProject,
    startProject: startHarborProject,
    advanceDay: advanceHarborDay,
    goals: harborGoals,
    recover(state) {
      startProjects(state, [
        "recycling-expansion", "compost-controls", "repair-reuse-program", "wastewater-upgrade",
        "hazardous-remediation", "wetland-restoration",
      ], startHarborProject);
      advanceUntil(state, advanceHarborDay, current => !current.activeProjects.length, "Harbor Loop first-stage");
      startHarborProject(state, "landfill-transition");
      advanceUntil(state, advanceHarborDay, current => current.flags.completed, "Harbor Loop");
    },
    statusLabel: selected => selected === "initial" ? "Initial pressure" : "Recovered plan",
    metrics: state => `${Math.round(state.metrics.wasteDiversion)}% diversion · ${Math.round(state.metrics.canalHealth)}% canal`,
  },
  "delta-reach": {
    name: "Delta Reach",
    focus: "Floodplain resilience",
    documentPath: "./assets/scenarios/contracts/delta-reach-authoring.json",
    adapter: deltaReachRuntimeAdapter,
    initialState: initialDeltaReachState,
    projects: DELTA_PROJECTS,
    canStartProject: canStartDeltaProject,
    startProject: startDeltaProject,
    advanceDay: advanceDeltaDay,
    goals: deltaGoals,
    recover(state) {
      startProjects(state, [
        "pump-upgrade", "wetland-reconnection", "living-shoreline", "green-streets", "shelter-retrofit",
        "clinic-resilience", "transit-evacuation", "grid-hardening", "housing-repair", "forest-watershed",
      ], startDeltaProject);
      advanceUntil(state, advanceDeltaDay, current => current.flags.completed, "Delta Reach");
    },
    statusLabel: selected => selected === "initial" ? "Initial exposure" : "Recovered plan",
    metrics: state => `${Math.round(state.metrics.floodRisk)}% risk · ${Math.round(state.metrics.habitat)}% habitat`,
  },
  "cedar-junction": {
    name: "Cedar Junction",
    focus: "Clean transportation",
    documentPath: "./assets/scenarios/contracts/cedar-junction-authoring.json",
    adapter: cedarJunctionRuntimeAdapter,
    initialState: initialCedarJunctionState,
    projects: CEDAR_PROJECTS,
    canStartProject: canStartCedarProject,
    startProject: startCedarProject,
    advanceDay: advanceCedarDay,
    goals: cedarGoals,
    recover(state) {
      startProjects(state, [
        "rapid-bus-corridor", "safe-streets", "battery-microgrid", "wind-repower",
        "grid-modernization", "housing-retrofit", "main-street-recovery", "parking-reform",
      ], startCedarProject);
      advanceUntil(state, advanceCedarDay, current => current.day >= 40, "Cedar Junction first-stage");
      startProjects(state, [
        "frequent-service", "protected-bike-network", "fleet-electrification", "transit-oriented-housing",
      ], startCedarProject);
      advanceUntil(state, advanceCedarDay, current => current.flags.completed, "Cedar Junction");
    },
    statusLabel: selected => selected === "initial" ? "Initial car dependence" : "Recovered mobility plan",
    metrics: state => `${Math.round(state.metrics.transportEmissions)}% emissions · ${Math.round(state.metrics.congestion)}% congestion · ${Math.round(state.metrics.access)}% access`,
  },
  "tidewater-bay": {
    name: "Tidewater Bay",
    focus: "Coastal water security",
    documentPath: "./assets/scenarios/contracts/tidewater-bay-authoring.json",
    adapter: tidewaterBayRuntimeAdapter,
    initialState: initialTidewaterBayState,
    projects: TIDEWATER_PROJECTS,
    canStartProject: canStartTidewaterProject,
    startProject: startTidewaterProject,
    advanceDay: advanceTidewaterDay,
    goals: tidewaterGoals,
    recover(state) {
      startProjects(state, [
        "potable-reuse-upgrade", "pump-resilience", "storage-expansion", "living-shoreline",
        "wetland-restoration", "hazardous-remediation", "demand-management", "battery-microgrid",
        "wind-repower", "grid-hardening", "housing-water-retrofits", "tourism-resilience",
      ], startTidewaterProject);
      advanceUntil(state, advanceTidewaterDay, current => current.day >= 32, "Tidewater Bay first-stage");
      startProjects(state, ["greenhouse-efficiency", "critical-facility-resilience"], startTidewaterProject);
      advanceUntil(state, advanceTidewaterDay, current => current.flags.completed, "Tidewater Bay");
    },
    statusLabel: selected => selected === "initial" ? "Initial water insecurity" : "Recovered water plan",
    metrics: state => `${Math.round(state.metrics.waterSecurity)}% security · ${Math.round(state.metrics.waterQuality)}% quality · ${Math.round(state.metrics.coastalHabitat)}% habitat`,
  },
  "pine-hollow": {
    name: "Pine Hollow",
    focus: "Forest-watershed resilience",
    documentPath: "./assets/scenarios/contracts/pine-hollow-authoring.json",
    adapter: pineHollowRuntimeAdapter,
    initialState: initialPineHollowState,
    projects: PINE_PROJECTS,
    canStartProject: canStartPineProject,
    startProject: startPineProject,
    advanceDay: advancePineDay,
    goals: pineGoals,
    recover(state) {
      startProjects(state, [
        "forest-thinning", "forest-restoration", "riparian-buffers", "slope-stabilization",
        "farm-soil-conservation", "hydro-fish-passage", "storage-resilience", "battery-microgrid",
        "grid-hardening", "grain-safety", "community-preparedness",
      ], startPineProject);
      advanceUntil(state, advancePineDay, current => current.day >= 32, "Pine Hollow first-stage");
      startProjects(state, ["prescribed-fire", "greenhouse-efficiency", "emergency-services"], startPineProject);
      advanceUntil(state, advancePineDay, current => current.flags.completed, "Pine Hollow");
    },
    statusLabel: selected => selected === "initial" ? "Initial watershed stress" : "Recovered watershed plan",
    metrics: state => `${Math.round(state.metrics.wildfireRisk)}% fire risk · ${Math.round(state.metrics.watershedHealth)}% watershed · ${Math.round(state.metrics.habitat)}% habitat`,
  },
  "sunstone-heights": {
    name: "Sunstone Heights",
    focus: "Heat-health resilience",
    documentPath: "./assets/scenarios/contracts/sunstone-heights-authoring.json",
    adapter: sunstoneHeightsRuntimeAdapter,
    initialState: initialSunstoneHeightsState,
    projects: SUNSTONE_PROJECTS,
    canStartProject: canStartSunstoneProject,
    startProject: startSunstoneProject,
    advanceDay: advanceSunstoneDay,
    goals: sunstoneGoals,
    recover(state) {
      startProjects(state, [
        "urban-canopy", "cool-streets", "clinic-resilience", "fire-ems-resilience",
        "housing-retrofits", "building-efficiency", "heat-safe-transit", "water-resilience",
        "battery-microgrid", "grid-hardening", "main-street-cooling", "shade-public-works", "clean-air-program",
      ], startSunstoneProject);
      advanceUntil(state, advanceSunstoneDay, current => current.day >= 34, "Sunstone Heights first-stage");
      startSunstoneProject(state, "cooling-centers");
      advanceUntil(state, advanceSunstoneDay, current => current.flags.completed, "Sunstone Heights");
    },
    statusLabel: selected => selected === "initial" ? "Initial heat emergency" : "Recovered heat-health plan",
    metrics: state => `${Math.round(state.metrics.heatExposure)}% heat · ${Math.round(state.metrics.coolingAccess)}% cooling · ${Math.round(state.metrics.healthCapacity)}% health`,
  },
  "prairie-fork": {
    name: "Prairie Fork",
    focus: "Agricultural watershed",
    documentPath: "./assets/scenarios/contracts/prairie-fork-authoring.json",
    adapter: prairieForkRuntimeAdapter,
    initialState: initialPrairieForkState,
    projects: PRAIRIE_PROJECTS,
    canStartProject: canStartPrairieProject,
    startProject: startPrairieProject,
    advanceDay: advancePrairieDay,
    goals: prairieGoals,
    recover(state) {
      startProjects(state, [
        "nutrient-management", "cover-crops", "riparian-buffers", "wetland-restoration",
        "precision-irrigation", "storage-resilience", "compost-upgrade", "pesticide-remediation",
        "grain-safety", "battery-microgrid", "wind-repower", "grid-hardening",
      ], startPrairieProject);
      advanceUntil(state, advancePrairieDay, current => current.day >= 32, "Prairie Fork first-stage");
      startProjects(state, [
        "greenhouse-efficiency", "treatment-upgrade", "farm-market-recovery", "rural-services",
      ], startPrairieProject);
      advanceUntil(state, advancePrairieDay, current => current.flags.completed, "Prairie Fork");
    },
    statusLabel: selected => selected === "initial" ? "Initial watershed crisis" : "Recovered agricultural watershed",
    metrics: state => `${Math.round(state.metrics.nutrientPollution)}% nutrients · ${Math.round(state.metrics.farmViability)}% farms · ${Math.round(state.metrics.waterQuality)}% water quality`,
  },
};

export const AUTHORED_SCENARIO_RUNTIME_IDS = Object.freeze(Object.keys(definitions));

export function authoredScenarioRuntimeDefinition(id) {
  const definition = definitions[id];
  if (!definition) throw new RangeError(`Unknown authored scenario runtime: ${id}.`);
  return definition;
}

export async function loadAuthoredScenarioRuntime(id, options = {}) {
  const definition = authoredScenarioRuntimeDefinition(id);
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== "function") throw new Error("Authored scenario runtime loading requires fetch.");
  const response = await fetchImpl(definition.documentPath);
  if (!response?.ok) throw new Error(`Failed to load authored scenario ${id}: ${response?.status ?? "unknown"}.`);
  const document = await response.json();
  if (document.id !== id) throw new Error(`Authored scenario id mismatch: expected ${id}, received ${document.id}.`);
  const initial = definition.initialState(document);
  const recovered = definition.initialState(document);
  definition.recover(recovered);
  return {
    id,
    definition,
    document,
    adapter: authoredCanonicalTerrainAdapter(id, definition.adapter),
    states: { initial, recovered },
  };
}

export function authoredScenarioRuntimeStatus(runtime, selected, report, spriteCount, assetErrorCount = 0) {
  const state = runtime.states[selected];
  const fallbackStatus = assetErrorCount
    ? ` · ${assetErrorCount} asset fallback${assetErrorCount === 1 ? "" : "s"}`
    : "";
  return `${runtime.definition.statusLabel(selected)} · ${report.operationalOverlaysDrawn} operational overlays · ${spriteCount} production sprites${fallbackStatus} · ${runtime.definition.metrics(state)}`;
}
