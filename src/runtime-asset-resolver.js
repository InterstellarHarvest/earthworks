const normalize = value => String(value ?? "")
  .trim()
  .toLowerCase()
  .replaceAll("_", "-")
  .replace(/\s+/g, "-");

const hash = value => {
  let result = 2166136261;
  for (const character of String(value)) {
    result ^= character.charCodeAt(0);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
};

const DEFAULT_TRAVEL_DIRECTION_MAP = Object.freeze({
  north: Object.freeze({ drawnDirection: "back", flipX: true }),
  east: Object.freeze({ drawnDirection: "front", flipX: false }),
  south: Object.freeze({ drawnDirection: "front", flipX: true }),
  west: Object.freeze({ drawnDirection: "back", flipX: false }),
});

function familyKey(manifest, familyId, kind = "structure") {
  const normalized = normalize(familyId);
  const direct = Object.keys(manifest.families || {}).find(key => normalize(key) === normalized);
  if (direct) return direct;
  return Object.keys(manifest.families || {}).find(key => {
    const family = manifest.families[key];
    return family.kind === kind && normalize(family.familyId) === normalized;
  }) || null;
}

function resolveState(family, request) {
  const candidates = [];
  if (request.forcedState !== undefined) candidates.push(request.forcedState);
  else {
    if (request.requestedState !== undefined) candidates.push(request.requestedState);
    candidates.push(...(request.candidateStates || []));
  }
  for (const candidate of candidates) {
    const normalized = normalize(candidate);
    const exact = Object.keys(family.states).find(state => normalize(state) === normalized);
    if (exact) return { state: exact, fallbackUsed: false };
    const alias = Object.keys(family.stateAliases || {}).find(state => normalize(state) === normalized);
    if (alias) return { state: family.stateAliases[alias], fallbackUsed: false };
  }
  if (request.forcedState !== undefined) {
    throw new RangeError(`Cannot force ${family.familyId} to unavailable state: ${request.forcedState}.`);
  }
  if (request.allowFallback === false) return null;
  return { state: family.defaultState, fallbackUsed: true };
}

function directionRequest(family, request) {
  if (request.direction === undefined || request.direction === null) {
    return { drawnDirection: null, flipX: false, travelDirection: null };
  }
  const direction = normalize(request.direction);
  if (["front", "back"].includes(direction)) {
    return { drawnDirection: direction, flipX: Boolean(request.flipX), travelDirection: null };
  }
  const map = family.travelDirectionMap || DEFAULT_TRAVEL_DIRECTION_MAP;
  const resolved = map[direction];
  if (!resolved) throw new RangeError(`Unknown travel direction: ${request.direction}.`);
  const projectionFacing = DEFAULT_TRAVEL_DIRECTION_MAP[direction];
  return {
    drawnDirection: resolved.drawnDirection,
    flipX: resolved.drawnDirection === projectionFacing.drawnDirection
      ? projectionFacing.flipX
      : Boolean(resolved.flipX),
    travelDirection: direction,
  };
}

export function validateRuntimeAssetManifest(manifest) {
  const errors = [];
  if (!manifest || manifest.schemaVersion !== 1) errors.push("Runtime asset manifest schemaVersion must be 1.");
  if (!manifest?.families || Array.isArray(manifest.families)) errors.push("Runtime asset manifest families must be an object.");
  for (const [key, family] of Object.entries(manifest?.families || {})) {
    if (key !== `${family.kind}.${family.familyId}`) errors.push(`${key} has an inconsistent family identity.`);
    if (!family.states?.[family.defaultState]) errors.push(`${key} has an unavailable default state.`);
    for (const [alias, target] of Object.entries(family.stateAliases || {})) {
      if (!family.states[target]) errors.push(`${key} alias ${alias} targets unavailable state ${target}.`);
    }
    for (const [state, records] of Object.entries(family.states || {})) {
      if (!Array.isArray(records) || !records.length) errors.push(`${key}/${state} has no records.`);
      for (const record of records || []) {
        if (!record.productionPath || !record.sha256) errors.push(`${key}/${state} has an incomplete record.`);
        if (!Array.isArray(record.canvas) || !Array.isArray(record.anchor)) errors.push(`${key}/${state} lacks geometry.`);
      }
    }
  }
  return errors;
}

export function runtimeAssetFamily(manifest, familyId, kind = "structure") {
  const normalizedId = normalize(familyId);
  const substitutionKey = Object.keys(manifest.familySubstitutions || {}).find(key =>
    normalize(key) === normalizedId
    || (key.startsWith(`${kind}.`) && normalize(key.slice(kind.length + 1)) === normalizedId));
  const key = substitutionKey || familyKey(manifest, familyId, kind);
  if (!key) return null;
  const substitution = manifest.familySubstitutions?.[key];
  if (!substitution) return { key, family: manifest.families[key], stateMap: null, substitutedFrom: null };
  return {
    key: substitution.familyId,
    family: manifest.families[substitution.familyId],
    stateMap: substitution.states || {},
    substitutedFrom: key,
  };
}

export function resolveRuntimeAsset(manifest, familyId, request = {}) {
  const resolvedFamily = runtimeAssetFamily(manifest, familyId, request.kind || "structure");
  if (!resolvedFamily) {
    if (request.allowMissingFamily) return null;
    throw new RangeError(`Unknown runtime asset family: ${familyId}.`);
  }
  const { family, stateMap, substitutedFrom } = resolvedFamily;
  const mappedRequest = { ...request };
  for (const field of ["forcedState", "requestedState"]) {
    if (mappedRequest[field] !== undefined && stateMap?.[mappedRequest[field]]) {
      mappedRequest[field] = stateMap[mappedRequest[field]];
    }
  }
  if (mappedRequest.candidateStates && stateMap) {
    mappedRequest.candidateStates = mappedRequest.candidateStates.map(state => stateMap[state] || state);
  }
  const stateResolution = resolveState(family, mappedRequest);
  if (!stateResolution) return null;
  const direction = directionRequest(family, request);
  let records = family.states[stateResolution.state];
  if (direction.drawnDirection) {
    const matching = records.filter(record => record.direction === direction.drawnDirection);
    if (matching.length) records = matching;
  }
  if (request.geometryVariantId) {
    const requestedGeometry = normalize(request.geometryVariantId);
    const matching = records.filter(record => normalize(record.geometryVariantId) === requestedGeometry);
    if (!matching.length) {
      if (request.allowMissingGeometryVariant) return null;
      throw new RangeError(
        `Unavailable geometry variant for ${family.familyId}/${stateResolution.state}: ${request.geometryVariantId}.`,
      );
    }
    records = matching;
  }
  if (request.visualVariantId) {
    const matching = records.filter(record => record.visualVariantId === request.visualVariantId);
    if (matching.length) records = matching;
  }
  const index = records.length === 1 ? 0 : hash(request.seed ?? `${family.familyId}:${stateResolution.state}`) % records.length;
  const record = records[index];
  return {
    familyId: family.familyId,
    catalogId: `${family.kind}.${family.familyId}`,
    substitutedFrom,
    kind: family.kind,
    state: stateResolution.state,
    fallbackUsed: stateResolution.fallbackUsed,
    variantIndex: index,
    flipX: direction.flipX,
    travelDirection: direction.travelDirection,
    ...record,
  };
}

export function runtimeAssetStateOptions(manifest, familyId, kind = "structure") {
  const resolved = runtimeAssetFamily(manifest, familyId, kind);
  return resolved ? Object.keys(resolved.family.states) : [];
}
