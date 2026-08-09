const clone = value => globalThis.structuredClone
  ? globalThis.structuredClone(value)
  : JSON.parse(JSON.stringify(value));

export const HARBOR_PROJECTS = {
  "wastewater-upgrade": {
    name: "Water reclamation upgrade",
    cost: 3800000,
    days: 46,
    dailyCost: 6200,
    effects: { canalHealth: 20, support: 3, jobs: 2 },
  },
  "pump-resilience": {
    name: "Stormwater pump resilience",
    cost: 2100000,
    days: 30,
    dailyCost: 2900,
    effects: { floodReadiness: 24, support: 2 },
  },
  "storage-rehabilitation": {
    name: "Water-storage rehabilitation",
    cost: 1700000,
    days: 26,
    dailyCost: 1800,
    effects: { floodReadiness: 8, support: 2 },
  },
  "landfill-transition": {
    name: "Landfill capping and transition",
    cost: 2500000,
    days: 40,
    dailyCost: 2500,
    prerequisites: ["recycling-expansion", "compost-controls"],
    effects: { landfillPressure: -27, canalHealth: 3, support: 4 },
  },
  "recycling-expansion": {
    name: "Materials-recovery expansion",
    cost: 2900000,
    days: 38,
    dailyCost: 3300,
    effects: { wasteDiversion: 19, landfillPressure: -13, jobs: 6 },
  },
  "compost-controls": {
    name: "Organics controls and markets",
    cost: 1300000,
    days: 24,
    dailyCost: 1600,
    effects: { wasteDiversion: 13, landfillPressure: -9, canalHealth: 5, support: 3, jobs: 2 },
  },
  "hazardous-remediation": {
    name: "Hazardous-site remediation",
    cost: 4200000,
    days: 52,
    dailyCost: 3000,
    effects: { canalHealth: 16, support: 8, jobs: 1 },
  },
  "repair-reuse-program": {
    name: "Repair, reuse, and procurement program",
    cost: 900000,
    days: 20,
    dailyCost: 1200,
    effects: { wasteDiversion: 12, landfillPressure: -9, support: 5, jobs: 4 },
  },
  "wetland-restoration": {
    name: "South Canal wetland restoration",
    cost: 2000000,
    days: 36,
    dailyCost: 1400,
    prerequisites: ["wastewater-upgrade"],
    effects: { canalHealth: 11, floodReadiness: 14, support: 3 },
  },
};

const BASE_TARGETS = {
  wasteDiversion: 28,
  canalHealth: 39,
  landfillPressure: 84,
  floodReadiness: 46,
  support: 51,
  jobs: 63,
};

const clamp = value => Math.max(0, Math.min(100, value));

export function harborProjectActive(state, projectId) {
  return state.activeProjects.some(project => project.id === projectId);
}

export function harborProjectComplete(state, projectId) {
  return state.completedProjects.includes(projectId);
}

function completedEffects(state) {
  const totals = Object.fromEntries(Object.keys(BASE_TARGETS).map(metric => [metric, 0]));
  for (const id of state.completedProjects) {
    for (const [metric, amount] of Object.entries(HARBOR_PROJECTS[id]?.effects || {})) {
      totals[metric] = (totals[metric] || 0) + amount;
    }
  }
  return totals;
}

export function harborMetricTargets(state) {
  const effects = completedEffects(state);
  const unmanagedCanalDecline = Math.min(22, state.day * 0.065);
  const unmanagedLandfillGrowth = Math.min(18, state.day * 0.06);
  return {
    wasteDiversion: clamp(BASE_TARGETS.wasteDiversion + effects.wasteDiversion),
    canalHealth: clamp(BASE_TARGETS.canalHealth - unmanagedCanalDecline + effects.canalHealth),
    landfillPressure: clamp(BASE_TARGETS.landfillPressure + unmanagedLandfillGrowth + effects.landfillPressure),
    floodReadiness: clamp(BASE_TARGETS.floodReadiness + effects.floodReadiness),
    support: clamp(BASE_TARGETS.support + effects.support),
    jobs: clamp(BASE_TARGETS.jobs + effects.jobs),
  };
}

export function harborGoals(state) {
  return [
    { id: "diversion", met: state.metrics.wasteDiversion >= 70, value: state.metrics.wasteDiversion, target: 70 },
    { id: "canal", met: state.metrics.canalHealth >= 72, value: state.metrics.canalHealth, target: 72 },
    { id: "landfill", met: state.metrics.landfillPressure <= 45, value: state.metrics.landfillPressure, target: 45 },
    { id: "support", met: state.metrics.support >= 65, value: state.metrics.support, target: 65 },
  ];
}

function updateLedger(state) {
  const projectOperations = state.completedProjects.reduce(
    (total, id) => total + (HARBOR_PROJECTS[id]?.dailyCost || 0),
    0,
  );
  const recoveryRevenue = Math.round(
    Math.max(0, state.metrics.wasteDiversion - 28) * 260
      + Math.max(0, state.metrics.jobs - 63) * 430,
  );
  state.ledger = {
    taxes: 72000,
    utilityFees: 31000,
    materialRevenue: 9000 + recoveryRevenue,
    coreServices: 77500,
    projectOperations,
    net: 72000 + 31000 + 9000 + recoveryRevenue - 77500 - projectOperations,
  };
}

export function initialHarborLoopState(document) {
  const state = clone(document.initialSimulation);
  state.activeProjects ||= [];
  state.completedProjects ||= [];
  state.metrics = { ...BASE_TARGETS, ...(state.metrics || {}) };
  state.stableDays = 0;
  state.flags = { completed: false, failed: false, unread: true, ...(state.flags || {}) };
  state.activity = ["Harbor Loop circular-economy contract opened."];
  updateLedger(state);
  return state;
}

export function canStartHarborProject(state, projectId) {
  const project = HARBOR_PROJECTS[projectId];
  if (!project) return { ok: false, reason: `Unknown Harbor Loop project: ${projectId}.` };
  if (state.flags.completed || state.flags.failed) return { ok: false, reason: "The scenario has ended." };
  if (harborProjectActive(state, projectId)) return { ok: false, reason: `${project.name} is already active.` };
  if (harborProjectComplete(state, projectId)) return { ok: false, reason: `${project.name} is already complete.` };
  const missing = (project.prerequisites || []).filter(id => !harborProjectComplete(state, id));
  if (missing.length) {
    return {
      ok: false,
      reason: `${project.name} requires ${missing.map(id => HARBOR_PROJECTS[id].name).join(" and ")}.`,
    };
  }
  if (state.funds < project.cost) return { ok: false, reason: `${project.name} exceeds the available reserve.` };
  return { ok: true };
}

export function startHarborProject(state, projectId) {
  const result = canStartHarborProject(state, projectId);
  if (!result.ok) return result;
  const project = HARBOR_PROJECTS[projectId];
  state.funds -= project.cost;
  state.activeProjects.push({ id: projectId, remaining: project.days });
  state.activity.unshift(`${project.name} authorized.`);
  return { ok: true };
}

export function advanceHarborDay(state) {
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
    state.activity.unshift(`${HARBOR_PROJECTS[project.id].name} completed.`);
  }

  const targets = harborMetricTargets(state);
  for (const metric of Object.keys(BASE_TARGETS)) {
    const difference = targets[metric] - state.metrics[metric];
    state.metrics[metric] = clamp(state.metrics[metric] + difference * 0.075);
  }

  updateLedger(state);
  state.funds += state.ledger.net;
  const allGoalsMet = harborGoals(state).every(goal => goal.met);
  state.stableDays = allGoalsMet ? state.stableDays + 1 : 0;
  if (state.stableDays >= 14) {
    state.flags.completed = true;
    state.speed = 0;
    state.activity.unshift("Harbor Loop met every recovery target for 14 consecutive days.");
  } else if (state.funds < -1000000 || state.metrics.canalHealth < 20 || state.day >= 365) {
    state.flags.failed = true;
    state.speed = 0;
    state.activity.unshift("Harbor Loop reached a contract failure condition.");
  }
  return state;
}

const STRUCTURAL_PROJECTS = {
  "sewage-works": ["wastewater-upgrade", "upgraded", "polluting-overflow"],
  "canal-pumps": ["pump-resilience", "upgraded", "baseline"],
  "north-reservoir": ["storage-rehabilitation", "upgraded", "low-storage"],
  "legacy-landfill": ["landfill-transition", "capped", "over-capacity", "baseline-active"],
  "materials-recovery": ["recycling-expansion", "upgraded", "overloaded"],
  "organics-yard": ["compost-controls", "upgraded", "poorly-managed"],
  "hazmat-depot": ["hazardous-remediation", "secured-upgraded", "leak-damaged"],
  "loop-grocery": ["repair-reuse-program", "upgraded", "baseline"],
  "circular-office": ["repair-reuse-program", "efficient-upgrade", "baseline"],
};

export function harborStructuralStateRequest(document, state, object, options = {}) {
  const authoredState = document.assetStateOverrides?.[object.id];
  if (options.authoringForce && authoredState) return { forcedState: authoredState };
  const transition = STRUCTURAL_PROJECTS[object.id];
  if (!transition) return { requestedState: authoredState || "baseline" };
  const [projectId, completedState, initialState, fallbackState = "baseline"] = transition;
  return {
    requestedState: harborProjectComplete(state, projectId) ? completedState : authoredState || initialState,
    candidateStates: [initialState, fallbackState],
  };
}
