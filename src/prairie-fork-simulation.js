const clone = value => globalThis.structuredClone
  ? globalThis.structuredClone(value)
  : JSON.parse(JSON.stringify(value));

export const PRAIRIE_PROJECTS = {
  "nutrient-management": {
    name: "Whole-farm nutrient management",
    cost: 1700000,
    days: 30,
    dailyCost: 1000,
    effects: { nutrientPollution: -25, waterQuality: 12, soilHealth: 10, support: 2 },
  },
  "cover-crops": {
    name: "Cover crops and reduced tillage",
    cost: 1400000,
    days: 26,
    dailyCost: 800,
    effects: { nutrientPollution: -12, soilHealth: 22, farmViability: 8, support: 2 },
  },
  "riparian-buffers": {
    name: "Riparian buffer network",
    cost: 1900000,
    days: 36,
    dailyCost: 900,
    effects: { nutrientPollution: -14, waterQuality: 15, habitat: 17, support: 3 },
  },
  "wetland-restoration": {
    name: "Floodplain wetland restoration",
    cost: 2100000,
    days: 38,
    dailyCost: 1200,
    effects: { nutrientPollution: -10, waterQuality: 8, habitat: 24, support: 3 },
  },
  "precision-irrigation": {
    name: "Precision irrigation and drought planning",
    cost: 1800000,
    days: 32,
    dailyCost: 1100,
    effects: { farmViability: 10, waterSecurity: 20, support: 2 },
  },
  "storage-resilience": {
    name: "Farm and drought water storage",
    cost: 1700000,
    days: 28,
    dailyCost: 1700,
    effects: { farmViability: 5, waterSecurity: 18, support: 2 },
  },
  "compost-upgrade": {
    name: "Agricultural compost controls",
    cost: 1200000,
    days: 24,
    dailyCost: 1300,
    effects: { nutrientPollution: -5, soilHealth: 15, farmViability: 6, support: 3 },
  },
  "pesticide-remediation": {
    name: "Legacy pesticide remediation",
    cost: 3300000,
    days: 44,
    dailyCost: 2200,
    effects: { nutrientPollution: -8, waterQuality: 12, soilHealth: 10, support: 8 },
  },
  "greenhouse-efficiency": {
    name: "Efficient protected agriculture",
    cost: 850000,
    days: 20,
    dailyCost: 600,
    prerequisites: ["precision-irrigation"],
    effects: { farmViability: 12, waterSecurity: 8, support: 2 },
  },
  "grain-safety": {
    name: "Grain dust and storage controls",
    cost: 1100000,
    days: 22,
    dailyCost: 800,
    effects: { farmViability: 6, support: 2 },
  },
  "treatment-upgrade": {
    name: "Water-recovery treatment upgrade",
    cost: 4100000,
    days: 48,
    dailyCost: 5900,
    prerequisites: ["nutrient-management"],
    effects: { nutrientPollution: -18, waterQuality: 20, waterSecurity: 4, support: 3 },
  },
  "battery-microgrid": {
    name: "Agricultural battery microgrid",
    cost: 2500000,
    days: 32,
    dailyCost: 2200,
    effects: { gridReliability: 24, support: 2 },
  },
  "wind-repower": {
    name: "Prairie wind repower",
    cost: 1100000,
    days: 20,
    dailyCost: 1000,
    effects: { gridReliability: 12, support: 1 },
  },
  "grid-hardening": {
    name: "Rural grid hardening",
    cost: 2700000,
    days: 36,
    dailyCost: 2700,
    effects: { gridReliability: 20, support: 2 },
  },
  "farm-market-recovery": {
    name: "Local farm-market recovery",
    cost: 1000000,
    days: 20,
    dailyCost: 900,
    prerequisites: ["compost-upgrade", "grain-safety"],
    effects: { farmViability: 10, support: 10 },
  },
  "rural-services": {
    name: "Rural clinic and watershed response",
    cost: 2600000,
    days: 36,
    dailyCost: 3100,
    prerequisites: ["battery-microgrid", "grid-hardening"],
    effects: { farmViability: 3, waterSecurity: 4, support: 8 },
  },
};

const BASE_TARGETS = {
  nutrientPollution: 84,
  waterQuality: 38,
  soilHealth: 36,
  farmViability: 45,
  waterSecurity: 42,
  habitat: 40,
  gridReliability: 58,
  support: 50,
};

const clamp = value => Math.max(0, Math.min(100, value));

export function prairieProjectActive(state, projectId) {
  return state.activeProjects.some(project => project.id === projectId);
}

export function prairieProjectComplete(state, projectId) {
  return state.completedProjects.includes(projectId);
}

function completedEffects(state) {
  const totals = Object.fromEntries(Object.keys(BASE_TARGETS).map(metric => [metric, 0]));
  for (const id of state.completedProjects) {
    for (const [metric, amount] of Object.entries(PRAIRIE_PROJECTS[id]?.effects || {})) {
      totals[metric] = (totals[metric] || 0) + amount;
    }
  }
  return totals;
}

export function prairieMetricTargets(state) {
  const effects = completedEffects(state);
  const nutrientGrowth = Math.min(15, state.day * 0.055);
  const waterDecline = Math.min(13, state.day * 0.04);
  const soilDecline = Math.min(13, state.day * 0.04);
  const farmDecline = Math.min(11, state.day * 0.03);
  const securityDecline = Math.min(13, state.day * 0.04);
  const habitatDecline = Math.min(11, state.day * 0.03);
  const gridDecline = Math.min(9, state.day * 0.025);
  return {
    nutrientPollution: clamp(BASE_TARGETS.nutrientPollution + nutrientGrowth + effects.nutrientPollution),
    waterQuality: clamp(BASE_TARGETS.waterQuality - waterDecline + effects.waterQuality),
    soilHealth: clamp(BASE_TARGETS.soilHealth - soilDecline + effects.soilHealth),
    farmViability: clamp(BASE_TARGETS.farmViability - farmDecline + effects.farmViability),
    waterSecurity: clamp(BASE_TARGETS.waterSecurity - securityDecline + effects.waterSecurity),
    habitat: clamp(BASE_TARGETS.habitat - habitatDecline + effects.habitat),
    gridReliability: clamp(BASE_TARGETS.gridReliability - gridDecline + effects.gridReliability),
    support: clamp(BASE_TARGETS.support + effects.support),
  };
}

export function prairieGoals(state) {
  return [
    { id: "nutrients", met: state.metrics.nutrientPollution <= 35, value: state.metrics.nutrientPollution, target: 35 },
    { id: "quality", met: state.metrics.waterQuality >= 72, value: state.metrics.waterQuality, target: 72 },
    { id: "soil", met: state.metrics.soilHealth >= 72, value: state.metrics.soilHealth, target: 72 },
    { id: "farms", met: state.metrics.farmViability >= 70, value: state.metrics.farmViability, target: 70 },
    { id: "security", met: state.metrics.waterSecurity >= 72, value: state.metrics.waterSecurity, target: 72 },
    { id: "habitat", met: state.metrics.habitat >= 70, value: state.metrics.habitat, target: 70 },
    { id: "grid", met: state.metrics.gridReliability >= 82, value: state.metrics.gridReliability, target: 82 },
    { id: "support", met: state.metrics.support >= 65, value: state.metrics.support, target: 65 },
  ];
}

function updateLedger(state) {
  const projectOperations = state.completedProjects.reduce(
    (total, id) => total + (PRAIRIE_PROJECTS[id]?.dailyCost || 0),
    0,
  );
  const watershedBenefits = Math.round(
    Math.max(0, 84 - state.metrics.nutrientPollution) * 190
      + Math.max(0, state.metrics.farmViability - 45) * 190
      + Math.max(0, state.metrics.waterQuality - 38) * 130,
  );
  state.ledger = {
    taxes: 70000,
    waterAndFarmFees: 30000,
    watershedGrant: 17000,
    watershedBenefits,
    coreServices: 88000,
    projectOperations,
    net: 70000 + 30000 + 17000 + watershedBenefits - 88000 - projectOperations,
  };
}

export function initialPrairieForkState(document) {
  const state = clone(document.initialSimulation);
  state.activeProjects ||= [];
  state.completedProjects ||= [];
  state.metrics = { ...BASE_TARGETS, ...(state.metrics || {}) };
  state.stableDays = 0;
  state.flags = { completed: false, failed: false, unread: true, ...(state.flags || {}) };
  state.activity = ["Prairie Fork agricultural-watershed contract opened."];
  updateLedger(state);
  return state;
}

export function canStartPrairieProject(state, projectId) {
  const project = PRAIRIE_PROJECTS[projectId];
  if (!project) return { ok: false, reason: `Unknown Prairie Fork project: ${projectId}.` };
  if (state.flags.completed || state.flags.failed) return { ok: false, reason: "The scenario has ended." };
  if (prairieProjectActive(state, projectId)) return { ok: false, reason: `${project.name} is already active.` };
  if (prairieProjectComplete(state, projectId)) return { ok: false, reason: `${project.name} is already complete.` };
  const missing = (project.prerequisites || []).filter(id => !prairieProjectComplete(state, id));
  if (missing.length) {
    return {
      ok: false,
      reason: `${project.name} requires ${missing.map(id => PRAIRIE_PROJECTS[id].name).join(" and ")}.`,
    };
  }
  if (state.funds < project.cost) return { ok: false, reason: `${project.name} exceeds the available reserve.` };
  return { ok: true };
}

export function startPrairieProject(state, projectId) {
  const result = canStartPrairieProject(state, projectId);
  if (!result.ok) return result;
  const project = PRAIRIE_PROJECTS[projectId];
  state.funds -= project.cost;
  state.activeProjects.push({ id: projectId, remaining: project.days });
  state.activity.unshift(`${project.name} authorized.`);
  return { ok: true };
}

export function advancePrairieDay(state) {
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
    state.activity.unshift(`${PRAIRIE_PROJECTS[project.id].name} completed.`);
  }

  const targets = prairieMetricTargets(state);
  for (const metric of Object.keys(BASE_TARGETS)) {
    state.metrics[metric] = clamp(state.metrics[metric] + (targets[metric] - state.metrics[metric]) * 0.075);
  }

  updateLedger(state);
  state.funds += state.ledger.net;
  const allGoalsMet = prairieGoals(state).every(goal => goal.met);
  state.stableDays = allGoalsMet ? state.stableDays + 1 : 0;
  if (state.stableDays >= 14) {
    state.flags.completed = true;
    state.speed = 0;
    state.activity.unshift("Prairie Fork held every agricultural-watershed target for 14 consecutive days.");
  } else if (
    state.funds < -1000000
    || state.metrics.nutrientPollution >= 97
    || state.metrics.waterQuality < 20
    || state.day >= 365
  ) {
    state.flags.failed = true;
    state.speed = 0;
    state.activity.unshift("Prairie Fork reached a contract failure condition.");
  }
  return state;
}

const STRUCTURAL_PROJECTS = {
  "prairie-grain": ["grain-safety", "dust-control-upgrade", "damaged"],
  "irrigation-greenhouse": ["greenhouse-efficiency", "efficient-upgrade", "damaged"],
  "organics-coop": ["compost-upgrade", "upgraded", "poorly-managed"],
  "farm-storage": ["storage-resilience", "upgraded", "low-storage"],
  "fork-treatment": ["treatment-upgrade", "upgraded", "polluting-overflow"],
  "farm-battery": ["battery-microgrid", "upgraded", "fault"],
  "prairie-wind": ["wind-repower", "baseline", "offline"],
  "farm-tower": ["grid-hardening", "upgraded", "damaged"],
  "legacy-pesticides": ["pesticide-remediation", "secured-upgraded", "leak-damaged"],
  "farm-clinic": ["rural-services", "resilient-upgraded", "damaged"],
  "watershed-works": ["rural-services", "resilient-upgraded", "damaged"],
  "river-ranch": ["rural-services", "energy-retrofit", "neglected"],
  "prairie-cottage": ["rural-services", "energy-retrofit", "neglected"],
  "farm-grocery": ["farm-market-recovery", "upgraded", "closed-vacant"],
  "watershed-office": ["farm-market-recovery", "efficient-upgrade", "vacant"],
};

export function prairieStructuralStateRequest(document, state, object, options = {}) {
  const authoredState = document.assetStateOverrides?.[object.id];
  if (options.authoringForce && authoredState) return { forcedState: authoredState };
  const transition = STRUCTURAL_PROJECTS[object.id];
  if (!transition) return { requestedState: authoredState || "baseline" };
  const [projectId, completedState, initialState] = transition;
  return {
    requestedState: prairieProjectComplete(state, projectId) ? completedState : authoredState || initialState,
    candidateStates: [initialState, "baseline"],
  };
}
