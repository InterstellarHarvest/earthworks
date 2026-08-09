const title = value => String(value)
  .replaceAll("-", " ")
  .replace(/([a-z])([A-Z])/g, "$1 $2")
  .replace(/\b\w/g, character => character.toUpperCase());

export function authoredScenarioSessionView(definition, state) {
  const activeProjects = state.activeProjects.map(active => {
    const project = definition.projects[active.id];
    const totalDays = project?.days || Math.max(1, active.remaining);
    const completedDays = Math.max(0, totalDays - active.remaining);
    return {
      id: active.id,
      name: project?.name || title(active.id),
      remaining: active.remaining,
      totalDays,
      progress: Math.max(0, Math.min(100, Math.round(completedDays / totalDays * 100))),
    };
  });
  const ledger = Object.entries(state.ledger || {})
    .filter(([, value]) => typeof value === "number" && Number.isFinite(value))
    .map(([id, value]) => ({ id, label: title(id), value }));
  const metrics = Object.entries(state.metrics || {})
    .filter(([, value]) => typeof value === "number" && Number.isFinite(value))
    .map(([id, value]) => ({ id, label: title(id), value }));
  const outcome = state.flags.completed
    ? "completed"
    : state.flags.failed
      ? "failed"
      : "active";
  return {
    outcome,
    activeProjects,
    activity: (state.activity || []).slice(0, 12),
    ledger,
    metrics,
    stableDays: state.stableDays || 0,
  };
}
