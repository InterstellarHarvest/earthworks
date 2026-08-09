const clone = value => globalThis.structuredClone
  ? globalThis.structuredClone(value)
  : JSON.parse(JSON.stringify(value));

export const PINE_PROJECTS = {
  "forest-thinning": {
    name: "Ecological forest thinning",
    cost: 1800000,
    days: 30,
    dailyCost: 1300,
    effects: { wildfireRisk: -25, watershedHealth: 8, habitat: 4, support: 2 },
  },
  "prescribed-fire": {
    name: "Prescribed-fire program",
    cost: 950000,
    days: 22,
    dailyCost: 900,
    prerequisites: ["forest-thinning"],
    effects: { wildfireRisk: -22, support: 3 },
  },
  "forest-restoration": {
    name: "Headwater forest restoration",
    cost: 2200000,
    days: 42,
    dailyCost: 1100,
    effects: { wildfireRisk: -10, watershedHealth: 20, habitat: 22, support: 3 },
  },
  "riparian-buffers": {
    name: "Riparian buffer restoration",
    cost: 1900000,
    days: 36,
    dailyCost: 1000,
    effects: { waterQuality: 20, watershedHealth: 12, habitat: 10, support: 2 },
  },
  "slope-stabilization": {
    name: "Eroding-slope stabilization",
    cost: 1400000,
    days: 28,
    dailyCost: 800,
    effects: { waterQuality: 14, watershedHealth: 15, support: 2 },
  },
  "farm-soil-conservation": {
    name: "Farm soil and water conservation",
    cost: 1700000,
    days: 28,
    dailyCost: 900,
    effects: { waterQuality: 8, watershedHealth: 6, farmResilience: 25, support: 3 },
  },
  "greenhouse-efficiency": {
    name: "Efficient protected agriculture",
    cost: 850000,
    days: 20,
    dailyCost: 600,
    prerequisites: ["farm-soil-conservation"],
    effects: { farmResilience: 15, support: 2 },
  },
  "hydro-fish-passage": {
    name: "Powerhouse fish passage",
    cost: 2100000,
    days: 34,
    dailyCost: 1200,
    effects: { waterQuality: 4, habitat: 15, gridReliability: 8, support: 2 },
  },
  "storage-resilience": {
    name: "Fire and drought water storage",
    cost: 1700000,
    days: 26,
    dailyCost: 1700,
    effects: { farmResilience: 8, emergencyReadiness: 8, support: 2 },
  },
  "emergency-services": {
    name: "Watershed emergency-services resilience",
    cost: 3800000,
    days: 42,
    dailyCost: 5200,
    prerequisites: ["battery-microgrid", "grid-hardening"],
    effects: { wildfireRisk: -5, emergencyReadiness: 40, support: 6 },
  },
  "battery-microgrid": {
    name: "Safe-shutoff battery microgrid",
    cost: 2400000,
    days: 30,
    dailyCost: 2100,
    effects: { emergencyReadiness: 3, gridReliability: 24, support: 2 },
  },
  "grid-hardening": {
    name: "Ignition-safe grid hardening",
    cost: 2600000,
    days: 32,
    dailyCost: 2700,
    effects: { emergencyReadiness: 2, gridReliability: 20, support: 2 },
  },
  "grain-safety": {
    name: "Grain dust and fire controls",
    cost: 1200000,
    days: 22,
    dailyCost: 900,
    effects: { farmResilience: 5, emergencyReadiness: 3, support: 2 },
  },
  "community-preparedness": {
    name: "Community preparedness and recovery",
    cost: 750000,
    days: 18,
    dailyCost: 700,
    effects: { emergencyReadiness: 8, support: 10 },
  },
};

const BASE_TARGETS = {
  wildfireRisk: 86,
  waterQuality: 42,
  watershedHealth: 35,
  habitat: 38,
  farmResilience: 44,
  emergencyReadiness: 40,
  gridReliability: 60,
  support: 49,
};

const clamp = value => Math.max(0, Math.min(100, value));

export function pineProjectActive(state, projectId) {
  return state.activeProjects.some(project => project.id === projectId);
}

export function pineProjectComplete(state, projectId) {
  return state.completedProjects.includes(projectId);
}

function completedEffects(state) {
  const totals = Object.fromEntries(Object.keys(BASE_TARGETS).map(metric => [metric, 0]));
  for (const id of state.completedProjects) {
    for (const [metric, amount] of Object.entries(PINE_PROJECTS[id]?.effects || {})) {
      totals[metric] = (totals[metric] || 0) + amount;
    }
  }
  return totals;
}

export function pineMetricTargets(state) {
  const effects = completedEffects(state);
  const fireGrowth = Math.min(12, state.day * 0.04);
  const waterDecline = Math.min(10, state.day * 0.03);
  const watershedDecline = Math.min(10, state.day * 0.03);
  const habitatDecline = Math.min(8, state.day * 0.025);
  const farmDecline = Math.min(8, state.day * 0.025);
  const readinessDecline = Math.min(6, state.day * 0.015);
  const gridDecline = Math.min(6, state.day * 0.015);
  return {
    wildfireRisk: clamp(BASE_TARGETS.wildfireRisk + fireGrowth + effects.wildfireRisk),
    waterQuality: clamp(BASE_TARGETS.waterQuality - waterDecline + effects.waterQuality),
    watershedHealth: clamp(BASE_TARGETS.watershedHealth - watershedDecline + effects.watershedHealth),
    habitat: clamp(BASE_TARGETS.habitat - habitatDecline + effects.habitat),
    farmResilience: clamp(BASE_TARGETS.farmResilience - farmDecline + effects.farmResilience),
    emergencyReadiness: clamp(BASE_TARGETS.emergencyReadiness - readinessDecline + effects.emergencyReadiness),
    gridReliability: clamp(BASE_TARGETS.gridReliability - gridDecline + effects.gridReliability),
    support: clamp(BASE_TARGETS.support + effects.support),
  };
}

export function pineGoals(state) {
  return [
    { id: "fire", met: state.metrics.wildfireRisk <= 38, value: state.metrics.wildfireRisk, target: 38 },
    { id: "quality", met: state.metrics.waterQuality >= 72, value: state.metrics.waterQuality, target: 72 },
    { id: "watershed", met: state.metrics.watershedHealth >= 72, value: state.metrics.watershedHealth, target: 72 },
    { id: "habitat", met: state.metrics.habitat >= 70, value: state.metrics.habitat, target: 70 },
    { id: "farms", met: state.metrics.farmResilience >= 70, value: state.metrics.farmResilience, target: 70 },
    { id: "readiness", met: state.metrics.emergencyReadiness >= 75, value: state.metrics.emergencyReadiness, target: 75 },
    { id: "grid", met: state.metrics.gridReliability >= 82, value: state.metrics.gridReliability, target: 82 },
    { id: "support", met: state.metrics.support >= 65, value: state.metrics.support, target: 65 },
  ];
}

function updateLedger(state) {
  const projectOperations = state.completedProjects.reduce(
    (total, id) => total + (PINE_PROJECTS[id]?.dailyCost || 0),
    0,
  );
  const avoidedLosses = Math.round(
    Math.max(0, 86 - state.metrics.wildfireRisk) * 250
      + Math.max(0, state.metrics.watershedHealth - 35) * 160
      + Math.max(0, state.metrics.farmResilience - 44) * 120,
  );
  state.ledger = {
    taxes: 76000,
    waterAndPower: 28000,
    resilienceGrant: 16000,
    avoidedLosses,
    coreServices: 91000,
    projectOperations,
    net: 76000 + 28000 + 16000 + avoidedLosses - 91000 - projectOperations,
  };
}

export function initialPineHollowState(document) {
  const state = clone(document.initialSimulation);
  state.activeProjects ||= [];
  state.completedProjects ||= [];
  state.metrics = { ...BASE_TARGETS, ...(state.metrics || {}) };
  state.stableDays = 0;
  state.flags = { completed: false, failed: false, unread: true, ...(state.flags || {}) };
  state.activity = ["Pine Hollow forest and watershed contract opened."];
  updateLedger(state);
  return state;
}

export function canStartPineProject(state, projectId) {
  const project = PINE_PROJECTS[projectId];
  if (!project) return { ok: false, reason: `Unknown Pine Hollow project: ${projectId}.` };
  if (state.flags.completed || state.flags.failed) return { ok: false, reason: "The scenario has ended." };
  if (pineProjectActive(state, projectId)) return { ok: false, reason: `${project.name} is already active.` };
  if (pineProjectComplete(state, projectId)) return { ok: false, reason: `${project.name} is already complete.` };
  const missing = (project.prerequisites || []).filter(id => !pineProjectComplete(state, id));
  if (missing.length) {
    return {
      ok: false,
      reason: `${project.name} requires ${missing.map(id => PINE_PROJECTS[id].name).join(" and ")}.`,
    };
  }
  if (state.funds < project.cost) return { ok: false, reason: `${project.name} exceeds the available reserve.` };
  return { ok: true };
}

export function startPineProject(state, projectId) {
  const result = canStartPineProject(state, projectId);
  if (!result.ok) return result;
  const project = PINE_PROJECTS[projectId];
  state.funds -= project.cost;
  state.activeProjects.push({ id: projectId, remaining: project.days });
  state.activity.unshift(`${project.name} authorized.`);
  return { ok: true };
}

export function advancePineDay(state) {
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
    state.activity.unshift(`${PINE_PROJECTS[project.id].name} completed.`);
  }

  const targets = pineMetricTargets(state);
  for (const metric of Object.keys(BASE_TARGETS)) {
    state.metrics[metric] = clamp(state.metrics[metric] + (targets[metric] - state.metrics[metric]) * 0.075);
  }

  updateLedger(state);
  state.funds += state.ledger.net;
  const allGoalsMet = pineGoals(state).every(goal => goal.met);
  state.stableDays = allGoalsMet ? state.stableDays + 1 : 0;
  if (state.stableDays >= 14) {
    state.flags.completed = true;
    state.speed = 0;
    state.activity.unshift("Pine Hollow held every watershed target for 14 consecutive days.");
  } else if (
    state.funds < -1000000
    || state.metrics.wildfireRisk >= 97
    || state.metrics.emergencyReadiness < 24
    || state.day >= 365
  ) {
    state.flags.failed = true;
    state.speed = 0;
    state.activity.unshift("Pine Hollow reached a contract failure condition.");
  }
  return state;
}

const STRUCTURAL_PROJECTS = {
  "hollow-powerhouse": ["hydro-fish-passage", "fish-passage-upgraded", "baseline"],
  "ridge-fire-station": ["emergency-services", "resilient-upgraded", "damaged"],
  "watershed-clinic": ["emergency-services", "resilient-upgraded", "damaged"],
  "emergency-storage": ["storage-resilience", "upgraded", "damaged"],
  "response-yard": ["emergency-services", "resilient-upgraded", "damaged"],
  "ridge-shelter": ["emergency-services", "resilient-upgraded", "damaged"],
  "watershed-battery": ["battery-microgrid", "upgraded", "fault"],
  "ridge-tower": ["grid-hardening", "upgraded", "damaged"],
  "north-grain": ["grain-safety", "dust-control-upgrade", "damaged"],
  "drought-greenhouse": ["greenhouse-efficiency", "efficient-upgrade", "damaged"],
  "forest-cottage": ["community-preparedness", "energy-retrofit", "neglected"],
  "farm-ranch": ["community-preparedness", "energy-retrofit", "neglected"],
  "hollow-grocery": ["community-preparedness", "upgraded", "closed-vacant"],
  "watershed-office": ["community-preparedness", "efficient-upgrade", "vacant"],
};

export function pineStructuralStateRequest(document, state, object, options = {}) {
  const authoredState = document.assetStateOverrides?.[object.id];
  if (options.authoringForce && authoredState) return { forcedState: authoredState };
  const transition = STRUCTURAL_PROJECTS[object.id];
  if (!transition) return { requestedState: authoredState || "baseline" };
  const [projectId, completedState, initialState] = transition;
  return {
    requestedState: pineProjectComplete(state, projectId) ? completedState : authoredState || initialState,
    candidateStates: [initialState, "baseline"],
  };
}
