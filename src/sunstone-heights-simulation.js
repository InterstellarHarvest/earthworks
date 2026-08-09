const clone = value => globalThis.structuredClone
  ? globalThis.structuredClone(value)
  : JSON.parse(JSON.stringify(value));

export const SUNSTONE_PROJECTS = {
  "urban-canopy": {
    name: "Urban canopy and shade network",
    cost: 2200000,
    days: 36,
    dailyCost: 1200,
    effects: { heatExposure: -24, airQuality: 22, support: 3 },
  },
  "cool-streets": {
    name: "Cool and permeable streets",
    cost: 2400000,
    days: 38,
    dailyCost: 1800,
    effects: { heatExposure: -14, mobilityAccess: 6, support: 3 },
  },
  "clinic-resilience": {
    name: "Heat-health clinic resilience",
    cost: 3000000,
    days: 34,
    dailyCost: 3500,
    effects: { healthCapacity: 22, coolingAccess: 8, support: 4 },
  },
  "cooling-centers": {
    name: "Neighborhood cooling-center network",
    cost: 1900000,
    days: 28,
    dailyCost: 3200,
    prerequisites: ["clinic-resilience", "battery-microgrid"],
    effects: { healthCapacity: 8, coolingAccess: 28, support: 6 },
  },
  "fire-ems-resilience": {
    name: "Fire and heat-EMS resilience",
    cost: 1700000,
    days: 26,
    dailyCost: 2200,
    effects: { healthCapacity: 12, support: 4 },
  },
  "housing-retrofits": {
    name: "Affordable cooling and housing retrofits",
    cost: 3400000,
    days: 46,
    dailyCost: 2600,
    effects: { heatExposure: -12, coolingAccess: 8, housingSafety: 35, support: 5 },
  },
  "building-efficiency": {
    name: "Efficient commercial cooling",
    cost: 2200000,
    days: 34,
    dailyCost: 1900,
    effects: { heatExposure: -8, gridReliability: 8, housingSafety: 5, support: 2 },
  },
  "heat-safe-transit": {
    name: "Heat-safe transit and walking access",
    cost: 1900000,
    days: 32,
    dailyCost: 2100,
    effects: { heatExposure: -4, coolingAccess: 4, mobilityAccess: 28, airQuality: 10, support: 4 },
  },
  "water-resilience": {
    name: "Emergency hydration and cooling water",
    cost: 1700000,
    days: 26,
    dailyCost: 1800,
    effects: { healthCapacity: 5, coolingAccess: 10, support: 2 },
  },
  "battery-microgrid": {
    name: "Cooling-center battery microgrid",
    cost: 2300000,
    days: 32,
    dailyCost: 2300,
    effects: { coolingAccess: 5, gridReliability: 25, support: 2 },
  },
  "grid-hardening": {
    name: "Peak-heat grid hardening",
    cost: 2400000,
    days: 38,
    dailyCost: 2900,
    effects: { gridReliability: 22, support: 2 },
  },
  "main-street-cooling": {
    name: "Main-street cooling and services",
    cost: 1200000,
    days: 22,
    dailyCost: 1300,
    effects: { coolingAccess: 5, mobilityAccess: 8, support: 9 },
  },
  "shade-public-works": {
    name: "Shade and streets public works",
    cost: 1800000,
    days: 30,
    dailyCost: 2000,
    effects: { heatExposure: -5, coolingAccess: 4, support: 3 },
  },
  "clean-air-program": {
    name: "Clean-air and smoke protection",
    cost: 1200000,
    days: 20,
    dailyCost: 900,
    effects: { heatExposure: -3, airQuality: 18, support: 2 },
  },
};

const BASE_TARGETS = {
  heatExposure: 88,
  healthCapacity: 42,
  coolingAccess: 35,
  gridReliability: 58,
  housingSafety: 40,
  mobilityAccess: 45,
  airQuality: 48,
  support: 50,
};

const clamp = value => Math.max(0, Math.min(100, value));

export function sunstoneProjectActive(state, projectId) {
  return state.activeProjects.some(project => project.id === projectId);
}

export function sunstoneProjectComplete(state, projectId) {
  return state.completedProjects.includes(projectId);
}

function completedEffects(state) {
  const totals = Object.fromEntries(Object.keys(BASE_TARGETS).map(metric => [metric, 0]));
  for (const id of state.completedProjects) {
    for (const [metric, amount] of Object.entries(SUNSTONE_PROJECTS[id]?.effects || {})) {
      totals[metric] = (totals[metric] || 0) + amount;
    }
  }
  return totals;
}

export function sunstoneMetricTargets(state) {
  const effects = completedEffects(state);
  const heatGrowth = Math.min(12, state.day * 0.04);
  const healthDecline = Math.min(8, state.day * 0.025);
  const coolingDecline = Math.min(10, state.day * 0.03);
  const gridDecline = Math.min(7, state.day * 0.02);
  const housingDecline = Math.min(8, state.day * 0.02);
  const mobilityDecline = Math.min(6, state.day * 0.015);
  const airDecline = Math.min(10, state.day * 0.03);
  return {
    heatExposure: clamp(BASE_TARGETS.heatExposure + heatGrowth + effects.heatExposure),
    healthCapacity: clamp(BASE_TARGETS.healthCapacity - healthDecline + effects.healthCapacity),
    coolingAccess: clamp(BASE_TARGETS.coolingAccess - coolingDecline + effects.coolingAccess),
    gridReliability: clamp(BASE_TARGETS.gridReliability - gridDecline + effects.gridReliability),
    housingSafety: clamp(BASE_TARGETS.housingSafety - housingDecline + effects.housingSafety),
    mobilityAccess: clamp(BASE_TARGETS.mobilityAccess - mobilityDecline + effects.mobilityAccess),
    airQuality: clamp(BASE_TARGETS.airQuality - airDecline + effects.airQuality),
    support: clamp(BASE_TARGETS.support + effects.support),
  };
}

export function sunstoneGoals(state) {
  return [
    { id: "heat", met: state.metrics.heatExposure <= 40, value: state.metrics.heatExposure, target: 40 },
    { id: "health", met: state.metrics.healthCapacity >= 75, value: state.metrics.healthCapacity, target: 75 },
    { id: "cooling", met: state.metrics.coolingAccess >= 78, value: state.metrics.coolingAccess, target: 78 },
    { id: "grid", met: state.metrics.gridReliability >= 82, value: state.metrics.gridReliability, target: 82 },
    { id: "housing", met: state.metrics.housingSafety >= 72, value: state.metrics.housingSafety, target: 72 },
    { id: "mobility", met: state.metrics.mobilityAccess >= 70, value: state.metrics.mobilityAccess, target: 70 },
    { id: "air", met: state.metrics.airQuality >= 70, value: state.metrics.airQuality, target: 70 },
    { id: "support", met: state.metrics.support >= 65, value: state.metrics.support, target: 65 },
  ];
}

function updateLedger(state) {
  const projectOperations = state.completedProjects.reduce(
    (total, id) => total + (SUNSTONE_PROJECTS[id]?.dailyCost || 0),
    0,
  );
  const avoidedCosts = Math.round(
    Math.max(0, 88 - state.metrics.heatExposure) * 250
      + Math.max(0, state.metrics.healthCapacity - 42) * 170
      + Math.max(0, state.metrics.gridReliability - 58) * 130,
  );
  state.ledger = {
    taxes: 88000,
    serviceFees: 22000,
    heatGrant: 16000,
    avoidedCosts,
    coreServices: 97000,
    projectOperations,
    net: 88000 + 22000 + 16000 + avoidedCosts - 97000 - projectOperations,
  };
}

export function initialSunstoneHeightsState(document) {
  const state = clone(document.initialSimulation);
  state.activeProjects ||= [];
  state.completedProjects ||= [];
  state.metrics = { ...BASE_TARGETS, ...(state.metrics || {}) };
  state.stableDays = 0;
  state.flags = { completed: false, failed: false, unread: true, ...(state.flags || {}) };
  state.activity = ["Sunstone Heights heat-health contract opened."];
  updateLedger(state);
  return state;
}

export function canStartSunstoneProject(state, projectId) {
  const project = SUNSTONE_PROJECTS[projectId];
  if (!project) return { ok: false, reason: `Unknown Sunstone Heights project: ${projectId}.` };
  if (state.flags.completed || state.flags.failed) return { ok: false, reason: "The scenario has ended." };
  if (sunstoneProjectActive(state, projectId)) return { ok: false, reason: `${project.name} is already active.` };
  if (sunstoneProjectComplete(state, projectId)) return { ok: false, reason: `${project.name} is already complete.` };
  const missing = (project.prerequisites || []).filter(id => !sunstoneProjectComplete(state, id));
  if (missing.length) {
    return {
      ok: false,
      reason: `${project.name} requires ${missing.map(id => SUNSTONE_PROJECTS[id].name).join(" and ")}.`,
    };
  }
  if (state.funds < project.cost) return { ok: false, reason: `${project.name} exceeds the available reserve.` };
  return { ok: true };
}

export function startSunstoneProject(state, projectId) {
  const result = canStartSunstoneProject(state, projectId);
  if (!result.ok) return result;
  const project = SUNSTONE_PROJECTS[projectId];
  state.funds -= project.cost;
  state.activeProjects.push({ id: projectId, remaining: project.days });
  state.activity.unshift(`${project.name} authorized.`);
  return { ok: true };
}

export function advanceSunstoneDay(state) {
  if (state.flags.completed || state.flags.failed) return state;
  state.day += 1;
  const date = new Date(`${state.date}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  state.date = date.toISOString().slice(0, 10);

  for (const active of state.activeProjects) active.remaining -= 1;
  const finished = state.activeProjects.filter(project => project.remaining <= 0);
  state.activeProjects = state.activeProjects.filter(project => project.remaining > 0);
  for (const project of finished) {
    if (!state.completedProjects.includes(project.id)) state.completedProjects.push(project.id);
    state.activity.unshift(`${SUNSTONE_PROJECTS[project.id].name} completed.`);
  }

  const targets = sunstoneMetricTargets(state);
  for (const metric of Object.keys(BASE_TARGETS)) {
    state.metrics[metric] = clamp(state.metrics[metric] + (targets[metric] - state.metrics[metric]) * 0.075);
  }

  updateLedger(state);
  state.funds += state.ledger.net;
  const allGoalsMet = sunstoneGoals(state).every(goal => goal.met);
  state.stableDays = allGoalsMet ? state.stableDays + 1 : 0;
  if (state.stableDays >= 14) {
    state.flags.completed = true;
    state.speed = 0;
    state.activity.unshift("Sunstone Heights held every heat-health target for 14 consecutive days.");
  } else if (
    state.funds < -1000000
    || state.metrics.heatExposure >= 98
    || state.metrics.healthCapacity < 24
    || state.day >= 365
  ) {
    state.flags.failed = true;
    state.speed = 0;
    state.activity.unshift("Sunstone Heights reached a contract failure condition.");
  }
  return state;
}

const STRUCTURAL_PROJECTS = {
  "heat-clinic": ["clinic-resilience", "resilient-upgraded", "damaged"],
  "cooling-shelter": ["cooling-centers", "resilient-upgraded", "damaged"],
  "heat-fire-station": ["fire-ems-resilience", "resilient-upgraded", "damaged"],
  "cooling-transit": ["heat-safe-transit", "clean-mobility-upgraded", "damaged"],
  "shade-works": ["shade-public-works", "resilient-upgraded", "damaged"],
  "cooling-storage": ["water-resilience", "upgraded", "low-storage"],
  "heat-battery": ["battery-microgrid", "upgraded", "fault"],
  "heat-tower": ["grid-hardening", "upgraded", "damaged"],
  "terrace-tower": ["housing-retrofits", "energy-retrofit", "neglected"],
  "sunstone-midrise": ["housing-retrofits", "energy-retrofit", "neglected"],
  "east-flats": ["housing-retrofits", "energy-retrofit", "neglected"],
  "civic-office": ["building-efficiency", "efficient-upgrade", "vacant"],
  "shade-grocery": ["main-street-cooling", "upgraded", "closed-vacant"],
  "cooling-cafe": ["main-street-cooling", "upgraded", "closed-vacant"],
  "sunstone-hotel": ["cooling-centers", "resilient-upgrade", "damaged"],
  "west-duplex": ["housing-retrofits", "energy-retrofit", "neglected"],
  "east-row-shops": ["main-street-cooling", "upgraded", "closed-vacant"],
};

export function sunstoneStructuralStateRequest(document, state, object, options = {}) {
  const authoredState = document.assetStateOverrides?.[object.id];
  if (options.authoringForce && authoredState) return { forcedState: authoredState };
  const transition = STRUCTURAL_PROJECTS[object.id];
  if (!transition) return { requestedState: authoredState || "baseline" };
  const [projectId, completedState, initialState] = transition;
  return {
    requestedState: sunstoneProjectComplete(state, projectId) ? completedState : authoredState || initialState,
    candidateStates: [initialState, "baseline"],
  };
}
