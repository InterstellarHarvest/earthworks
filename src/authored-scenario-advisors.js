const profiles = [
  {
    id: "environment",
    name: "Dr. Lena Ortiz",
    role: "Environmental Science",
    portrait: "./assets/sprites/advisors/environment.png",
  },
  {
    id: "utilities",
    name: "Samir Patel",
    role: "Utilities Engineering",
    portrait: "./assets/sprites/advisors/utilities.png",
  },
  {
    id: "budget",
    name: "Mara Chen",
    role: "Budget Office",
    portrait: "./assets/sprites/advisors/budget.png",
  },
  {
    id: "health",
    name: "Dr. June Bell",
    role: "Public Health",
    portrait: "./assets/sprites/advisors/health.png",
  },
  {
    id: "planning",
    name: "Eli Mercer",
    role: "Planning & Agriculture",
    portrait: "./assets/sprites/advisors/planning.png",
  },
  {
    id: "community",
    name: "Rosa Alvarez",
    role: "Community Liaison",
    portrait: "./assets/sprites/advisors/community.png",
  },
];

export const AUTHORED_SCENARIO_ADVISORS = Object.freeze(
  profiles.map(profile => Object.freeze({ ...profile })),
);

const profileById = new Map(AUTHORED_SCENARIO_ADVISORS.map(profile => [profile.id, profile]));

const hasAny = (value, words) => words.some(word => value.includes(word));

function advisorForGoal(goal, source = {}) {
  const value = `${goal?.id || ""} ${source.metric || ""} ${source.label || ""}`.toLowerCase();
  if (hasAny(value, ["support", "afford", "equity", "trust"])) return "community";
  if (hasAny(value, ["health", "cooling", "safety", "readiness", "emergency"])) return "health";
  if (hasAny(value, ["grid", "reliability", "security", "electric", "power", "flood"])) return "utilities";
  if (hasAny(value, [
    "habitat", "canal", "quality", "nutrient", "soil", "watershed", "emission", "pollution",
    "landfill", "wildfire", "heat",
  ])) return "environment";
  if (hasAny(value, ["access", "congestion", "housing", "farm", "job", "diversion", "transport"])) return "planning";
  return "community";
}

export function authoredAdvisorForObject(object) {
  if (!object) return null;
  const family = `${object.assetFamily || ""} ${object.kind || ""}`.toLowerCase();
  if (hasAny(family, ["hospital", "clinic", "shelter", "fire-station", "public-safety"])) return "health";
  if (hasAny(family, [
    "water", "pump", "battery", "wind", "transmission", "hydro", "geothermal", "substation",
    "power", "public-works",
  ])) return "utilities";
  if (hasAny(family, ["landfill", "recycling", "compost", "hazardous", "wetland"])) return "environment";
  if (hasAny(family, ["community", "library", "school", "town-hall"])) return "community";
  if (hasAny(family, [
    "home", "apartment", "shop", "office", "transit", "farm", "grain", "greenhouse", "market",
  ])) return "planning";
  return "community";
}

const number = value => Math.round(Number(value) || 0).toLocaleString("en-US");

function documentedGoals(document, definition, state) {
  const sources = new Map((document.brief?.goals || []).map(goal => [goal.id, goal]));
  return definition.goals(state).map(goal => {
    const source = sources.get(goal.id) || {};
    return {
      ...goal,
      source,
      advisorId: advisorForGoal(goal, source),
    };
  });
}

function projectContribution(project, goal) {
  const effect = project.effects?.[goal.source.metric];
  if (typeof effect !== "number") return 0;
  const helpful = goal.source.direction === "maximum" ? effect < 0 : effect > 0;
  return helpful ? Math.abs(effect) : 0;
}

function projectRecommendation(definition, state, goal) {
  if (!goal?.source.metric) return null;
  const candidates = Object.entries(definition.projects)
    .map(([id, project]) => ({
      id,
      project,
      contribution: projectContribution(project, goal),
      active: state.activeProjects.some(candidate => candidate.id === id),
      complete: state.completedProjects.includes(id),
    }))
    .filter(candidate => candidate.contribution > 0 && !candidate.complete)
    .map(candidate => ({
      ...candidate,
      availability: candidate.active
        ? { ok: false, reason: "Already under construction" }
        : definition.canStartProject(state, candidate.id),
    }))
    .sort((left, right) =>
      Number(right.active) - Number(left.active)
      || Number(right.availability.ok) - Number(left.availability.ok)
      || right.contribution - left.contribution);
  return candidates[0] || null;
}

function budgetReport(state) {
  const ledgerEntries = Object.values(state.ledger || {}).filter(value => Number.isFinite(value));
  const net = Number.isFinite(state.ledger?.net)
    ? state.ledger.net
    : ledgerEntries.reduce((sum, value) => sum + value, 0);
  const activeCommitment = state.activeProjects.length;
  return {
    message: `${number(state.funds)} remains in the project reserve. The latest daily ledger is ${net >= 0 ? "positive" : "negative"} ${number(Math.abs(net))}.`,
    recommendation: activeCommitment
      ? `${activeCommitment} project${activeCommitment === 1 ? " is" : "s are"} under construction; preserve enough reserve for their operating commitments.`
      : "Compare project prerequisites and modeled effects before committing the next capital package.",
    projectId: null,
  };
}

function goalReport(definition, state, goal) {
  if (!goal) {
    return {
      message: "No contract target is currently available for this department.",
      recommendation: "Review current field conditions and coordinate the next cross-department action.",
      projectId: null,
    };
  }
  const direction = goal.source.direction === "maximum" ? "ceiling" : "target";
  const gap = Math.abs(goal.value - goal.target);
  const reading = goal.met
    ? `${Math.round(goal.value)} is holding at the ${Math.round(goal.target)} ${direction}.`
    : `${Math.round(goal.value)} is ${Math.round(gap)} points ${goal.source.direction === "maximum" ? "above" : "below"} the ${Math.round(goal.target)} ${direction}.`;
  const candidate = projectRecommendation(definition, state, goal);
  let recommendation = "Coordinate an intervention that changes this metric without weakening another contract target.";
  if (candidate?.active) {
    const active = state.activeProjects.find(project => project.id === candidate.id);
    recommendation = `${candidate.project.name} is underway with ${active.remaining} days remaining; track the trend through completion.`;
  } else if (candidate?.availability.ok) {
    recommendation = `${candidate.project.name} is ready to authorize and models a ${candidate.contribution}-point contribution toward this target.`;
  } else if (candidate) {
    recommendation = `${candidate.project.name} is relevant but unavailable: ${candidate.availability.reason}.`;
  }
  return {
    message: `${goal.source.label || goal.id}. ${reading}`,
    recommendation,
    projectId: candidate?.id || null,
  };
}

export function authoredScenarioAdvisorView(document, definition, state, selectedAdvisorId = null) {
  const goals = documentedGoals(document, definition, state);
  const unmet = goals.filter(goal => !goal.met);
  const primaryGoal = unmet[0] || goals[0] || null;
  const primaryAdvisorId = state.flags?.failed
    ? "community"
    : state.flags?.completed
      ? "community"
      : primaryGoal?.advisorId || "community";
  const advisorId = profileById.has(selectedAdvisorId) ? selectedAdvisorId : primaryAdvisorId;
  const advisor = profileById.get(advisorId);
  const ownedGoal = unmet.find(goal => goal.advisorId === advisorId)
    || goals.find(goal => goal.advisorId === advisorId)
    || primaryGoal;
  let report = advisorId === "budget"
    ? budgetReport(state)
    : goalReport(definition, state, ownedGoal);
  if (state.flags?.completed) {
    report = {
      message: `Every ${document.name} contract target is holding.`,
      recommendation: "Keep the recovered systems funded and monitor them through the closeout period.",
      projectId: null,
    };
  } else if (state.flags?.failed) {
    report = {
      message: `${document.name} has reached a contract failure condition.`,
      recommendation: "Review the activity record, reset the session, and sequence the next recovery plan around earlier pressure points.",
      projectId: null,
    };
  }
  return {
    advisors: AUTHORED_SCENARIO_ADVISORS,
    advisor,
    advisorId,
    primaryAdvisorId,
    isPriorityAdvisor: advisorId === primaryAdvisorId,
    goalId: ownedGoal?.id || null,
    message: report.message,
    recommendation: report.recommendation,
    projectId: report.projectId,
    recentActivity: state.activity?.[0] || "No field activity recorded.",
  };
}
