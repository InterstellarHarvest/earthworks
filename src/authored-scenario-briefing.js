const title = value => String(value)
  .replaceAll("-", " ")
  .replace(/([a-z])([A-Z])/g, "$1 $2")
  .replace(/\b\w/g, character => character.toUpperCase());

export function authoredProjectEffects(project) {
  return Object.entries(project?.effects || {}).map(([metric, value]) => ({
    metric,
    label: title(metric),
    value,
    summary: `${title(metric)} ${value >= 0 ? "+" : "−"}${Math.abs(value)}`,
  }));
}

export function authoredProjectPrerequisites(project, projects) {
  return (project?.prerequisites || []).map(id => ({
    id,
    name: projects[id]?.name || title(id),
  }));
}

export function authoredScenarioBriefing(document, definition, state) {
  const goalSources = new Map((document.brief?.goals || []).map(goal => [goal.id, goal]));
  const goals = definition.goals(state).map(goal => {
    const source = goalSources.get(goal.id) || {};
    return {
      ...goal,
      label: source.label || title(goal.id),
      metric: source.metric || goal.id,
      direction: source.direction || "minimum",
      progress: `${Math.round(goal.value)} / ${Math.round(goal.target)}`,
    };
  });
  return {
    name: document.name,
    focus: definition.focus,
    headline: document.brief?.headline || `Guide ${document.name} toward a stable recovery.`,
    systems: (document.brief?.systems || []).map(system => title(system)),
    funds: state.funds,
    goals,
    projectCount: Object.keys(definition.projects).length,
    initialActivity: state.activity?.at(-1) || state.activity?.[0] || "Contract opened.",
    failureNotice: "The contract can end if emergency borrowing, a critical system threshold, or the scenario deadline is breached.",
  };
}
