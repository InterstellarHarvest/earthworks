const title = value => String(value)
  .replaceAll("-", " ")
  .replace(/([a-z])([A-Z])/g, "$1 $2")
  .replace(/\b\w/g, character => character.toUpperCase());

export function authoredObjectInspection(document, state, adapter, object) {
  if (!object) return null;
  const request = adapter.structuralStateRequest(document, state, object);
  const structuralState = request.forcedState
    || request.requestedState
    || request.candidateStates?.[0]
    || document.assetStateOverrides?.[object.id]
    || "baseline";
  return {
    id: object.id,
    name: object.name || title(object.id),
    description: object.description || "No site description is available.",
    family: title(object.assetFamily || object.kind || "structure"),
    structuralState: title(structuralState),
    footprint: `${object.w || 1}×${object.h || 1}`,
    coordinates: `${object.x}, ${object.y}`,
  };
}

export function authoredScenarioGuidance(document, definition, state) {
  const goals = definition.goals(state);
  const goalDocuments = new Map((document.brief?.goals || []).map(goal => [goal.id, goal]));
  const unmet = goals.filter(goal => !goal.met);
  const priority = unmet[0] || goals[0] || null;
  const source = priority ? goalDocuments.get(priority.id) : null;
  return {
    headline: document.brief?.headline || `Guide ${document.name} toward a stable recovery.`,
    priority: priority
      ? source?.label || `${title(priority.id)}: ${Math.round(priority.value)} / ${priority.target}`
      : "Review the scenario conditions.",
    goalsMet: goals.filter(goal => goal.met).length,
    goalCount: goals.length,
    recentActivity: state.activity?.[0] || "No field activity recorded.",
  };
}
