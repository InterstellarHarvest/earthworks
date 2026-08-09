const clone = value => globalThis.structuredClone
  ? globalThis.structuredClone(value)
  : JSON.parse(JSON.stringify(value));

export const TIDEWATER_PROJECTS = {
  "potable-reuse-upgrade": {
    name: "Advanced water-reuse upgrade",
    cost: 4000000,
    days: 50,
    dailyCost: 6500,
    effects: { waterSecurity: 23, waterQuality: 24, support: 3 },
  },
  "pump-resilience": {
    name: "Marsh-edge pump resilience",
    cost: 2300000,
    days: 32,
    dailyCost: 2800,
    effects: { waterQuality: 4, floodReadiness: 25, support: 2 },
  },
  "storage-expansion": {
    name: "Emergency water-storage expansion",
    cost: 2000000,
    days: 30,
    dailyCost: 1900,
    effects: { waterSecurity: 18, floodReadiness: 4, support: 2 },
  },
  "living-shoreline": {
    name: "Living shoreline restoration",
    cost: 2200000,
    days: 36,
    dailyCost: 1400,
    effects: { coastalHabitat: 22, floodReadiness: 10, support: 3 },
  },
  "wetland-restoration": {
    name: "Coastal marsh restoration",
    cost: 2200000,
    days: 38,
    dailyCost: 1500,
    effects: { waterQuality: 8, coastalHabitat: 24, floodReadiness: 12, support: 3 },
  },
  "hazardous-remediation": {
    name: "Legacy coastal-site remediation",
    cost: 3500000,
    days: 48,
    dailyCost: 2600,
    effects: { waterQuality: 18, support: 8 },
  },
  "demand-management": {
    name: "Water affordability and demand management",
    cost: 850000,
    days: 20,
    dailyCost: 900,
    effects: { waterSecurity: 12, householdAffordability: 10, support: 4 },
  },
  "greenhouse-efficiency": {
    name: "Efficient local-food irrigation",
    cost: 950000,
    days: 22,
    dailyCost: 700,
    prerequisites: ["demand-management"],
    effects: { waterSecurity: 8, householdAffordability: 4, support: 2 },
  },
  "battery-microgrid": {
    name: "Water-system battery microgrid",
    cost: 2500000,
    days: 32,
    dailyCost: 2200,
    effects: { floodReadiness: 3, gridReliability: 25, support: 2 },
  },
  "wind-repower": {
    name: "Bay Ridge wind repower",
    cost: 1100000,
    days: 20,
    dailyCost: 1100,
    effects: { gridReliability: 12, support: 1 },
  },
  "grid-hardening": {
    name: "Coastal water-grid hardening",
    cost: 2900000,
    days: 32,
    dailyCost: 2800,
    effects: { floodReadiness: 4, gridReliability: 20, support: 2 },
  },
  "critical-facility-resilience": {
    name: "Critical-facility water resilience",
    cost: 3100000,
    days: 40,
    dailyCost: 3100,
    prerequisites: ["battery-microgrid", "grid-hardening"],
    effects: { floodReadiness: 16, support: 6 },
  },
  "housing-water-retrofits": {
    name: "Affordable housing water retrofits",
    cost: 3400000,
    days: 42,
    dailyCost: 1900,
    effects: { waterSecurity: 6, householdAffordability: 22, support: 5 },
  },
  "tourism-resilience": {
    name: "Water-wise coastal tourism recovery",
    cost: 1100000,
    days: 22,
    dailyCost: 1000,
    effects: { coastalHabitat: 2, householdAffordability: 8, support: 4 },
  },
};

const BASE_TARGETS = {
  waterSecurity: 34,
  waterQuality: 38,
  coastalHabitat: 36,
  floodReadiness: 42,
  gridReliability: 56,
  householdAffordability: 45,
  support: 48,
};

const clamp = value => Math.max(0, Math.min(100, value));

export function tidewaterProjectActive(state, projectId) {
  return state.activeProjects.some(project => project.id === projectId);
}

export function tidewaterProjectComplete(state, projectId) {
  return state.completedProjects.includes(projectId);
}

function completedEffects(state) {
  const totals = Object.fromEntries(Object.keys(BASE_TARGETS).map(metric => [metric, 0]));
  for (const id of state.completedProjects) {
    for (const [metric, amount] of Object.entries(TIDEWATER_PROJECTS[id]?.effects || {})) {
      totals[metric] = (totals[metric] || 0) + amount;
    }
  }
  return totals;
}

export function tidewaterMetricTargets(state) {
  const effects = completedEffects(state);
  const waterDecline = Math.min(18, state.day * 0.065);
  const qualityDecline = Math.min(14, state.day * 0.045);
  const habitatDecline = Math.min(12, state.day * 0.035);
  const floodDecline = Math.min(12, state.day * 0.035);
  const gridDecline = Math.min(9, state.day * 0.025);
  const affordabilityDecline = Math.min(12, state.day * 0.03);
  return {
    waterSecurity: clamp(BASE_TARGETS.waterSecurity - waterDecline + effects.waterSecurity),
    waterQuality: clamp(BASE_TARGETS.waterQuality - qualityDecline + effects.waterQuality),
    coastalHabitat: clamp(BASE_TARGETS.coastalHabitat - habitatDecline + effects.coastalHabitat),
    floodReadiness: clamp(BASE_TARGETS.floodReadiness - floodDecline + effects.floodReadiness),
    gridReliability: clamp(BASE_TARGETS.gridReliability - gridDecline + effects.gridReliability),
    householdAffordability: clamp(BASE_TARGETS.householdAffordability - affordabilityDecline + effects.householdAffordability),
    support: clamp(BASE_TARGETS.support + effects.support),
  };
}

export function tidewaterGoals(state) {
  return [
    { id: "security", met: state.metrics.waterSecurity >= 75, value: state.metrics.waterSecurity, target: 75 },
    { id: "quality", met: state.metrics.waterQuality >= 72, value: state.metrics.waterQuality, target: 72 },
    { id: "habitat", met: state.metrics.coastalHabitat >= 70, value: state.metrics.coastalHabitat, target: 70 },
    { id: "flooding", met: state.metrics.floodReadiness >= 75, value: state.metrics.floodReadiness, target: 75 },
    { id: "grid", met: state.metrics.gridReliability >= 82, value: state.metrics.gridReliability, target: 82 },
    { id: "affordability", met: state.metrics.householdAffordability >= 65, value: state.metrics.householdAffordability, target: 65 },
    { id: "support", met: state.metrics.support >= 65, value: state.metrics.support, target: 65 },
  ];
}

function updateLedger(state) {
  const projectOperations = state.completedProjects.reduce(
    (total, id) => total + (TIDEWATER_PROJECTS[id]?.dailyCost || 0),
    0,
  );
  const avoidedCosts = Math.round(
    Math.max(0, state.metrics.waterSecurity - 34) * 210
      + Math.max(0, state.metrics.floodReadiness - 42) * 170
      + Math.max(0, state.metrics.waterQuality - 38) * 130,
  );
  state.ledger = {
    taxes: 86000,
    waterFees: 32000,
    resilienceGrant: 15000,
    avoidedCosts,
    coreServices: 100000,
    projectOperations,
    net: 86000 + 32000 + 15000 + avoidedCosts - 100000 - projectOperations,
  };
}

export function initialTidewaterBayState(document) {
  const state = clone(document.initialSimulation);
  state.activeProjects ||= [];
  state.completedProjects ||= [];
  state.metrics = { ...BASE_TARGETS, ...(state.metrics || {}) };
  state.stableDays = 0;
  state.flags = { completed: false, failed: false, unread: true, ...(state.flags || {}) };
  state.activity = ["Tidewater Bay coastal water-security contract opened."];
  updateLedger(state);
  return state;
}

export function canStartTidewaterProject(state, projectId) {
  const project = TIDEWATER_PROJECTS[projectId];
  if (!project) return { ok: false, reason: `Unknown Tidewater Bay project: ${projectId}.` };
  if (state.flags.completed || state.flags.failed) return { ok: false, reason: "The scenario has ended." };
  if (tidewaterProjectActive(state, projectId)) return { ok: false, reason: `${project.name} is already active.` };
  if (tidewaterProjectComplete(state, projectId)) return { ok: false, reason: `${project.name} is already complete.` };
  const missing = (project.prerequisites || []).filter(id => !tidewaterProjectComplete(state, id));
  if (missing.length) {
    return {
      ok: false,
      reason: `${project.name} requires ${missing.map(id => TIDEWATER_PROJECTS[id].name).join(" and ")}.`,
    };
  }
  if (state.funds < project.cost) return { ok: false, reason: `${project.name} exceeds the available reserve.` };
  return { ok: true };
}

export function startTidewaterProject(state, projectId) {
  const result = canStartTidewaterProject(state, projectId);
  if (!result.ok) return result;
  const project = TIDEWATER_PROJECTS[projectId];
  state.funds -= project.cost;
  state.activeProjects.push({ id: projectId, remaining: project.days });
  state.activity.unshift(`${project.name} authorized.`);
  return { ok: true };
}

export function advanceTidewaterDay(state) {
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
    state.activity.unshift(`${TIDEWATER_PROJECTS[project.id].name} completed.`);
  }

  const targets = tidewaterMetricTargets(state);
  for (const metric of Object.keys(BASE_TARGETS)) {
    state.metrics[metric] = clamp(state.metrics[metric] + (targets[metric] - state.metrics[metric]) * 0.075);
  }

  updateLedger(state);
  state.funds += state.ledger.net;
  const allGoalsMet = tidewaterGoals(state).every(goal => goal.met);
  state.stableDays = allGoalsMet ? state.stableDays + 1 : 0;
  if (state.stableDays >= 14) {
    state.flags.completed = true;
    state.speed = 0;
    state.activity.unshift("Tidewater Bay held every water-security target for 14 consecutive days.");
  } else if (
    state.funds < -1000000
    || state.metrics.waterSecurity < 19
    || state.metrics.waterQuality < 18
    || state.day >= 365
  ) {
    state.flags.failed = true;
    state.speed = 0;
    state.activity.unshift("Tidewater Bay reached a contract failure condition.");
  }
  return state;
}

const STRUCTURAL_PROJECTS = {
  "bay-reuse-plant": ["potable-reuse-upgrade", "upgraded", "polluting-overflow"],
  "marsh-pumps": ["pump-resilience", "upgraded", "offline"],
  "east-storage": ["storage-expansion", "upgraded", "low-storage"],
  "legacy-hazmat": ["hazardous-remediation", "secured-upgraded", "leak-damaged"],
  "water-battery": ["battery-microgrid", "upgraded", "fault"],
  "bay-wind": ["wind-repower", "baseline", "offline"],
  "coastal-tower": ["grid-hardening", "upgraded", "damaged"],
  "bay-clinic": ["critical-facility-resilience", "resilient-upgraded", "damaged"],
  "harbor-shelter": ["critical-facility-resilience", "resilient-upgraded", "damaged"],
  "coastal-works": ["critical-facility-resilience", "resilient-upgraded", "damaged"],
  "marsh-hotel": ["tourism-resilience", "resilient-upgrade", "damaged"],
  "bay-apartments": ["housing-water-retrofits", "energy-retrofit", "damaged"],
  "fisher-cottage": ["housing-water-retrofits", "energy-retrofit", "flood-damaged"],
  "harbor-grocery": ["demand-management", "upgraded", "closed-vacant"],
  "water-office": ["demand-management", "efficient-upgrade", "vacant"],
  "saltwise-greenhouse": ["greenhouse-efficiency", "efficient-upgrade", "damaged"],
};

export function tidewaterStructuralStateRequest(document, state, object, options = {}) {
  const authoredState = document.assetStateOverrides?.[object.id];
  if (options.authoringForce && authoredState) return { forcedState: authoredState };
  const transition = STRUCTURAL_PROJECTS[object.id];
  if (!transition) return { requestedState: authoredState || "baseline" };
  const [projectId, completedState, initialState] = transition;
  return {
    requestedState: tidewaterProjectComplete(state, projectId) ? completedState : authoredState || initialState,
    candidateStates: [initialState, "baseline"],
  };
}
