const clone = value => globalThis.structuredClone
  ? globalThis.structuredClone(value)
  : JSON.parse(JSON.stringify(value));

export const DELTA_PROJECTS = {
  "pump-upgrade": {
    name: "West Levee pump upgrade",
    cost: 2200000,
    days: 32,
    dailyCost: 3200,
    effects: { floodRisk: -18, evacuationReadiness: 5 },
  },
  "storage-resilience": {
    name: "Emergency water-storage resilience",
    cost: 1600000,
    days: 26,
    dailyCost: 1800,
    prerequisites: ["pump-upgrade"],
    effects: { floodRisk: -6, evacuationReadiness: 6, support: 2 },
  },
  "wetland-reconnection": {
    name: "Floodplain wetland reconnection",
    cost: 2400000,
    days: 38,
    dailyCost: 1500,
    effects: { floodRisk: -14, habitat: 24, support: 2 },
  },
  "living-shoreline": {
    name: "Living shoreline restoration",
    cost: 2000000,
    days: 34,
    dailyCost: 1300,
    effects: { floodRisk: -9, habitat: 18, support: 2 },
  },
  "green-streets": {
    name: "Permeable green-street network",
    cost: 2700000,
    days: 42,
    dailyCost: 2600,
    effects: { floodRisk: -12, evacuationReadiness: 4, support: 3 },
  },
  "shelter-retrofit": {
    name: "Community-shelter retrofit",
    cost: 1500000,
    days: 24,
    dailyCost: 1900,
    effects: { evacuationReadiness: 20, support: 6 },
  },
  "clinic-resilience": {
    name: "Regional clinic resilience",
    cost: 2600000,
    days: 36,
    dailyCost: 3400,
    effects: { evacuationReadiness: 12, support: 5 },
  },
  "response-yard-resilience": {
    name: "Public-works response-yard resilience",
    cost: 1600000,
    days: 26,
    dailyCost: 2200,
    prerequisites: ["shelter-retrofit"],
    effects: { evacuationReadiness: 12, support: 4 },
  },
  "transit-evacuation": {
    name: "Transit evacuation upgrade",
    cost: 1700000,
    days: 28,
    dailyCost: 2100,
    effects: { evacuationReadiness: 12, support: 4 },
  },
  "grid-hardening": {
    name: "Flood-safe grid hardening",
    cost: 3000000,
    days: 44,
    dailyCost: 3600,
    effects: { gridReliability: 32, evacuationReadiness: 4, support: 2 },
  },
  "housing-repair": {
    name: "Flood-safe housing repair",
    cost: 2400000,
    days: 40,
    dailyCost: 1700,
    effects: { housingSafety: 38, support: 8 },
  },
  "fish-passage": {
    name: "Powerhouse fish passage",
    cost: 1900000,
    days: 32,
    dailyCost: 1200,
    prerequisites: ["wetland-reconnection"],
    effects: { habitat: 12, gridReliability: 8, support: 2 },
  },
  "forest-watershed": {
    name: "Headwater forest recovery",
    cost: 1300000,
    days: 28,
    dailyCost: 900,
    effects: { floodRisk: -5, habitat: 14, support: 2 },
  },
};

const BASE_TARGETS = {
  floodRisk: 82,
  evacuationReadiness: 38,
  habitat: 34,
  gridReliability: 58,
  housingSafety: 40,
  support: 49,
};

const clamp = value => Math.max(0, Math.min(100, value));

export function deltaProjectActive(state, projectId) {
  return state.activeProjects.some(project => project.id === projectId);
}

export function deltaProjectComplete(state, projectId) {
  return state.completedProjects.includes(projectId);
}

function completedEffects(state) {
  const totals = Object.fromEntries(Object.keys(BASE_TARGETS).map(metric => [metric, 0]));
  for (const id of state.completedProjects) {
    for (const [metric, amount] of Object.entries(DELTA_PROJECTS[id]?.effects || {})) {
      totals[metric] = (totals[metric] || 0) + amount;
    }
  }
  return totals;
}

export function deltaMetricTargets(state) {
  const effects = completedEffects(state);
  const floodGrowth = Math.min(17, state.day * 0.06);
  const habitatDecline = Math.min(14, state.day * 0.045);
  const gridDecline = Math.min(10, state.day * 0.03);
  return {
    floodRisk: clamp(BASE_TARGETS.floodRisk + floodGrowth + effects.floodRisk),
    evacuationReadiness: clamp(BASE_TARGETS.evacuationReadiness + effects.evacuationReadiness),
    habitat: clamp(BASE_TARGETS.habitat - habitatDecline + effects.habitat),
    gridReliability: clamp(BASE_TARGETS.gridReliability - gridDecline + effects.gridReliability),
    housingSafety: clamp(BASE_TARGETS.housingSafety + effects.housingSafety),
    support: clamp(BASE_TARGETS.support + effects.support),
  };
}

export function deltaGoals(state) {
  return [
    { id: "risk", met: state.metrics.floodRisk <= 35, value: state.metrics.floodRisk, target: 35 },
    { id: "readiness", met: state.metrics.evacuationReadiness >= 75, value: state.metrics.evacuationReadiness, target: 75 },
    { id: "habitat", met: state.metrics.habitat >= 70, value: state.metrics.habitat, target: 70 },
    { id: "grid", met: state.metrics.gridReliability >= 85, value: state.metrics.gridReliability, target: 85 },
    { id: "housing", met: state.metrics.housingSafety >= 75, value: state.metrics.housingSafety, target: 75 },
    { id: "support", met: state.metrics.support >= 65, value: state.metrics.support, target: 65 },
  ];
}

function updateLedger(state) {
  const projectOperations = state.completedProjects.reduce(
    (total, id) => total + (DELTA_PROJECTS[id]?.dailyCost || 0),
    0,
  );
  const avoidedLosses = Math.round(
    Math.max(0, 82 - state.metrics.floodRisk) * 320
      + Math.max(0, state.metrics.gridReliability - 58) * 210,
  );
  state.ledger = {
    taxes: 82000,
    utilityFees: 27000,
    resilienceGrant: 15000,
    avoidedLosses,
    coreServices: 89000,
    projectOperations,
    net: 82000 + 27000 + 15000 + avoidedLosses - 89000 - projectOperations,
  };
}

export function initialDeltaReachState(document) {
  const state = clone(document.initialSimulation);
  state.activeProjects ||= [];
  state.completedProjects ||= [];
  state.metrics = { ...BASE_TARGETS, ...(state.metrics || {}) };
  state.stableDays = 0;
  state.flags = { completed: false, failed: false, unread: true, ...(state.flags || {}) };
  state.activity = ["Delta Reach floodplain-resilience contract opened."];
  updateLedger(state);
  return state;
}

export function canStartDeltaProject(state, projectId) {
  const project = DELTA_PROJECTS[projectId];
  if (!project) return { ok: false, reason: `Unknown Delta Reach project: ${projectId}.` };
  if (state.flags.completed || state.flags.failed) return { ok: false, reason: "The scenario has ended." };
  if (deltaProjectActive(state, projectId)) return { ok: false, reason: `${project.name} is already active.` };
  if (deltaProjectComplete(state, projectId)) return { ok: false, reason: `${project.name} is already complete.` };
  const missing = (project.prerequisites || []).filter(id => !deltaProjectComplete(state, id));
  if (missing.length) {
    return {
      ok: false,
      reason: `${project.name} requires ${missing.map(id => DELTA_PROJECTS[id].name).join(" and ")}.`,
    };
  }
  if (state.funds < project.cost) return { ok: false, reason: `${project.name} exceeds the available reserve.` };
  return { ok: true };
}

export function startDeltaProject(state, projectId) {
  const result = canStartDeltaProject(state, projectId);
  if (!result.ok) return result;
  const project = DELTA_PROJECTS[projectId];
  state.funds -= project.cost;
  state.activeProjects.push({ id: projectId, remaining: project.days });
  state.activity.unshift(`${project.name} authorized.`);
  return { ok: true };
}

export function advanceDeltaDay(state) {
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
    state.activity.unshift(`${DELTA_PROJECTS[project.id].name} completed.`);
  }

  const targets = deltaMetricTargets(state);
  for (const metric of Object.keys(BASE_TARGETS)) {
    state.metrics[metric] = clamp(state.metrics[metric] + (targets[metric] - state.metrics[metric]) * 0.075);
  }

  updateLedger(state);
  state.funds += state.ledger.net;
  const allGoalsMet = deltaGoals(state).every(goal => goal.met);
  state.stableDays = allGoalsMet ? state.stableDays + 1 : 0;
  if (state.stableDays >= 14) {
    state.flags.completed = true;
    state.speed = 0;
    state.activity.unshift("Delta Reach held every resilience target for 14 consecutive days.");
  } else if (
    state.funds < -1000000
    || state.metrics.floodRisk >= 96
    || state.metrics.evacuationReadiness < 25
    || state.day >= 365
  ) {
    state.flags.failed = true;
    state.speed = 0;
    state.activity.unshift("Delta Reach reached a contract failure condition.");
  }
  return state;
}

const STRUCTURAL_PROJECTS = {
  "levee-pumps": ["pump-upgrade", "upgraded", "offline"],
  "emergency-storage": ["storage-resilience", "upgraded", "damaged"],
  "river-powerhouse": ["fish-passage", "fish-passage-upgraded", "baseline"],
  "west-shelter": ["shelter-retrofit", "resilient-upgraded", "damaged"],
  "regional-clinic": ["clinic-resilience", "resilient-upgraded", "damaged"],
  "response-yard": ["response-yard-resilience", "resilient-upgraded", "damaged"],
  "evacuation-station": ["transit-evacuation", "clean-mobility-upgraded", "damaged"],
  "willow-apartments": ["housing-repair", "baseline", "damaged"],
  "marsh-view-flats": ["housing-repair", "baseline", "damaged"],
  "ranch-home": ["housing-repair", "baseline", "flood-damaged"],
  "grid-battery": ["grid-hardening", "upgraded", "fault"],
  "floodplain-tower": ["grid-hardening", "upgraded", "damaged"],
};

export function deltaStructuralStateRequest(document, state, object, options = {}) {
  const authoredState = document.assetStateOverrides?.[object.id];
  if (options.authoringForce && authoredState) return { forcedState: authoredState };
  const transition = STRUCTURAL_PROJECTS[object.id];
  if (!transition) return { requestedState: authoredState || "baseline" };
  const [projectId, completedState, initialState] = transition;
  return {
    requestedState: deltaProjectComplete(state, projectId) ? completedState : authoredState || initialState,
    candidateStates: [initialState, "baseline"],
  };
}
