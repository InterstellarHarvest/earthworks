const clone = value => globalThis.structuredClone
  ? globalThis.structuredClone(value)
  : JSON.parse(JSON.stringify(value));

export const CEDAR_PROJECTS = {
  "rapid-bus-corridor": {
    name: "Rapid bus and priority corridor",
    cost: 4000000,
    days: 40,
    dailyCost: 4800,
    effects: { transportEmissions: -24, congestion: -19, access: 18, support: 3 },
  },
  "frequent-service": {
    name: "Frequent all-day transit service",
    cost: 1700000,
    days: 24,
    dailyCost: 5200,
    prerequisites: ["rapid-bus-corridor"],
    effects: { transportEmissions: -10, congestion: -8, access: 16, support: 4 },
  },
  "safe-streets": {
    name: "Safe crossings and complete streets",
    cost: 2400000,
    days: 32,
    dailyCost: 2400,
    effects: { congestion: -4, access: 6, roadSafety: 34, support: 5 },
  },
  "protected-bike-network": {
    name: "Protected bicycle network",
    cost: 1700000,
    days: 28,
    dailyCost: 1700,
    prerequisites: ["safe-streets"],
    effects: { transportEmissions: -11, congestion: -10, access: 10, roadSafety: 10, support: 4 },
  },
  "fleet-electrification": {
    name: "Municipal fleet electrification",
    cost: 3000000,
    days: 38,
    dailyCost: 3600,
    prerequisites: ["battery-microgrid", "grid-modernization"],
    effects: { transportEmissions: -12, gridReadiness: -4, support: 2 },
  },
  "battery-microgrid": {
    name: "Mobility battery and microgrid",
    cost: 2500000,
    days: 30,
    dailyCost: 2300,
    effects: { gridReadiness: 24, support: 2 },
  },
  "wind-repower": {
    name: "Cedar Ridge wind repower",
    cost: 1100000,
    days: 20,
    dailyCost: 1100,
    effects: { transportEmissions: -5, gridReadiness: 12, support: 1 },
  },
  "grid-modernization": {
    name: "Transportation-grid modernization",
    cost: 2900000,
    days: 36,
    dailyCost: 2800,
    effects: { gridReadiness: 22, support: 2 },
  },
  "housing-retrofit": {
    name: "Affordable housing and energy retrofit",
    cost: 3800000,
    days: 46,
    dailyCost: 2600,
    effects: { transportEmissions: -5, access: 3, housingAffordability: 25, support: 5 },
  },
  "transit-oriented-housing": {
    name: "Transit-oriented affordable housing",
    cost: 3400000,
    days: 42,
    dailyCost: 2100,
    prerequisites: ["rapid-bus-corridor"],
    effects: { congestion: -5, access: 14, housingAffordability: 20, support: 6 },
  },
  "main-street-recovery": {
    name: "Main-street access and vacancy recovery",
    cost: 1200000,
    days: 22,
    dailyCost: 1300,
    effects: { access: 7, housingAffordability: 6, support: 9 },
  },
  "parking-reform": {
    name: "Parking and transportation-demand reform",
    cost: 600000,
    days: 14,
    dailyCost: 500,
    effects: { transportEmissions: -7, congestion: -10, access: 2 },
  },
};

const BASE_TARGETS = {
  transportEmissions: 84,
  congestion: 78,
  access: 42,
  roadSafety: 40,
  gridReadiness: 54,
  housingAffordability: 46,
  support: 50,
};

const clamp = value => Math.max(0, Math.min(100, value));

export function cedarProjectActive(state, projectId) {
  return state.activeProjects.some(project => project.id === projectId);
}

export function cedarProjectComplete(state, projectId) {
  return state.completedProjects.includes(projectId);
}

function completedEffects(state) {
  const totals = Object.fromEntries(Object.keys(BASE_TARGETS).map(metric => [metric, 0]));
  for (const id of state.completedProjects) {
    for (const [metric, amount] of Object.entries(CEDAR_PROJECTS[id]?.effects || {})) {
      totals[metric] = (totals[metric] || 0) + amount;
    }
  }
  return totals;
}

export function cedarMetricTargets(state) {
  const effects = completedEffects(state);
  const emissionsGrowth = Math.min(16, state.day * 0.05);
  const congestionGrowth = Math.min(18, state.day * 0.06);
  const safetyDecline = Math.min(12, state.day * 0.035);
  const gridDecline = Math.min(8, state.day * 0.02);
  const affordabilityDecline = Math.min(12, state.day * 0.03);
  return {
    transportEmissions: clamp(BASE_TARGETS.transportEmissions + emissionsGrowth + effects.transportEmissions),
    congestion: clamp(BASE_TARGETS.congestion + congestionGrowth + effects.congestion),
    access: clamp(BASE_TARGETS.access + effects.access),
    roadSafety: clamp(BASE_TARGETS.roadSafety - safetyDecline + effects.roadSafety),
    gridReadiness: clamp(BASE_TARGETS.gridReadiness - gridDecline + effects.gridReadiness),
    housingAffordability: clamp(BASE_TARGETS.housingAffordability - affordabilityDecline + effects.housingAffordability),
    support: clamp(BASE_TARGETS.support + effects.support),
  };
}

export function cedarGoals(state) {
  return [
    { id: "emissions", met: state.metrics.transportEmissions <= 38, value: state.metrics.transportEmissions, target: 38 },
    { id: "congestion", met: state.metrics.congestion <= 45, value: state.metrics.congestion, target: 45 },
    { id: "access", met: state.metrics.access >= 75, value: state.metrics.access, target: 75 },
    { id: "safety", met: state.metrics.roadSafety >= 72, value: state.metrics.roadSafety, target: 72 },
    { id: "grid", met: state.metrics.gridReadiness >= 82, value: state.metrics.gridReadiness, target: 82 },
    { id: "housing", met: state.metrics.housingAffordability >= 65, value: state.metrics.housingAffordability, target: 65 },
    { id: "support", met: state.metrics.support >= 65, value: state.metrics.support, target: 65 },
  ];
}

function updateLedger(state) {
  const projectOperations = state.completedProjects.reduce(
    (total, id) => total + (CEDAR_PROJECTS[id]?.dailyCost || 0),
    0,
  );
  const mobilityBenefits = Math.round(
    Math.max(0, 84 - state.metrics.transportEmissions) * 240
      + Math.max(0, 78 - state.metrics.congestion) * 180
      + Math.max(0, state.metrics.access - 42) * 140,
  );
  state.ledger = {
    taxes: 90000,
    transitAndParking: 18000,
    mobilityGrant: 12000,
    mobilityBenefits,
    coreServices: 97000,
    projectOperations,
    net: 90000 + 18000 + 12000 + mobilityBenefits - 97000 - projectOperations,
  };
}

export function initialCedarJunctionState(document) {
  const state = clone(document.initialSimulation);
  state.activeProjects ||= [];
  state.completedProjects ||= [];
  state.metrics = { ...BASE_TARGETS, ...(state.metrics || {}) };
  state.stableDays = 0;
  state.flags = { completed: false, failed: false, unread: true, ...(state.flags || {}) };
  state.activity = ["Cedar Junction clean-transportation contract opened."];
  updateLedger(state);
  return state;
}

export function canStartCedarProject(state, projectId) {
  const project = CEDAR_PROJECTS[projectId];
  if (!project) return { ok: false, reason: `Unknown Cedar Junction project: ${projectId}.` };
  if (state.flags.completed || state.flags.failed) return { ok: false, reason: "The scenario has ended." };
  if (cedarProjectActive(state, projectId)) return { ok: false, reason: `${project.name} is already active.` };
  if (cedarProjectComplete(state, projectId)) return { ok: false, reason: `${project.name} is already complete.` };
  const missing = (project.prerequisites || []).filter(id => !cedarProjectComplete(state, id));
  if (missing.length) {
    return {
      ok: false,
      reason: `${project.name} requires ${missing.map(id => CEDAR_PROJECTS[id].name).join(" and ")}.`,
    };
  }
  if (state.funds < project.cost) return { ok: false, reason: `${project.name} exceeds the available reserve.` };
  return { ok: true };
}

export function startCedarProject(state, projectId) {
  const result = canStartCedarProject(state, projectId);
  if (!result.ok) return result;
  const project = CEDAR_PROJECTS[projectId];
  state.funds -= project.cost;
  state.activeProjects.push({ id: projectId, remaining: project.days });
  state.activity.unshift(`${project.name} authorized.`);
  return { ok: true };
}

export function advanceCedarDay(state) {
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
    state.activity.unshift(`${CEDAR_PROJECTS[project.id].name} completed.`);
  }

  const targets = cedarMetricTargets(state);
  for (const metric of Object.keys(BASE_TARGETS)) {
    state.metrics[metric] = clamp(state.metrics[metric] + (targets[metric] - state.metrics[metric]) * 0.08);
  }

  updateLedger(state);
  state.funds += state.ledger.net;
  const allGoalsMet = cedarGoals(state).every(goal => goal.met);
  state.stableDays = allGoalsMet ? state.stableDays + 1 : 0;
  if (state.stableDays >= 14) {
    state.flags.completed = true;
    state.speed = 0;
    state.activity.unshift("Cedar Junction held every clean-mobility target for 14 consecutive days.");
  } else if (
    state.funds < -1000000
    || state.metrics.transportEmissions >= 97
    || state.metrics.roadSafety < 25
    || state.day >= 365
  ) {
    state.flags.failed = true;
    state.speed = 0;
    state.activity.unshift("Cedar Junction reached a contract failure condition.");
  }
  return state;
}

const STRUCTURAL_PROJECTS = {
  "central-mobility-hub": ["rapid-bus-corridor", "clean-mobility-upgraded", "damaged"],
  "north-transit-hub": ["frequent-service", "clean-mobility-upgraded", "baseline"],
  "electric-fleet-depot": ["fleet-electrification", "resilient-upgraded", "damaged"],
  "mobility-battery": ["battery-microgrid", "upgraded", "fault"],
  "cedar-wind": ["wind-repower", "baseline", "offline"],
  "junction-tower": ["grid-modernization", "upgraded", "damaged"],
  "west-clinic": ["safe-streets", "resilient-upgraded", "baseline"],
  "station-highrise": ["housing-retrofit", "energy-retrofit", "neglected"],
  "junction-midrise": ["housing-retrofit", "energy-retrofit", "neglected"],
  "east-lowrise": ["housing-retrofit", "energy-retrofit", "neglected"],
  "west-duplex": ["housing-retrofit", "energy-retrofit", "neglected"],
  "south-craftsman": ["housing-retrofit", "energy-retrofit", "neglected"],
  "civic-office": ["main-street-recovery", "efficient-upgrade", "vacant"],
  "junction-grocery": ["main-street-recovery", "upgraded", "closed-vacant"],
  "station-cafe": ["main-street-recovery", "upgraded", "closed-vacant"],
  "east-row-shops": ["main-street-recovery", "upgraded", "closed-vacant"],
};

export function cedarStructuralStateRequest(document, state, object, options = {}) {
  const authoredState = document.assetStateOverrides?.[object.id];
  if (options.authoringForce && authoredState) return { forcedState: authoredState };
  const transition = STRUCTURAL_PROJECTS[object.id];
  if (!transition) return { requestedState: authoredState || "baseline" };
  const [projectId, completedState, initialState] = transition;
  return {
    requestedState: cedarProjectComplete(state, projectId) ? completedState : authoredState || initialState,
    candidateStates: [initialState, "baseline"],
  };
}
