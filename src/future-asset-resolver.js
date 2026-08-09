const normalizeState = value => String(value ?? "")
  .trim()
  .toLowerCase()
  .replaceAll("_", "-")
  .replace(/\s+/g, "-");

function manifestFamilies(manifest) {
  if (!manifest || !Array.isArray(manifest.families)) throw new TypeError("Asset manifest must contain a families array.");
  return manifest.families;
}

function validGeometryPair(value) {
  return Array.isArray(value)
    && value.length === 2
    && value.every(number => Number.isInteger(number) && number >= 0);
}

function familyGeometry(manifest, family) {
  const canvas = family.canvas || manifest.canvas || null;
  const anchor = family.anchor || manifest.anchor || null;
  return {
    canvas,
    anchor,
  };
}

export function validateFutureAssetManifest(manifest) {
  const errors = [];
  const seen = new Set();
  if (Boolean(manifest.canvas) !== Boolean(manifest.anchor)) {
    errors.push("Manifest must declare both default canvas and anchor or neither.");
  }
  if (
    manifest.canvas
    && (!validGeometryPair(manifest.canvas) || manifest.canvas.some(value => value < 1))
  ) {
    errors.push("Manifest default canvas must be a positive integer pair.");
  }
  if (manifest.anchor && !validGeometryPair(manifest.anchor)) {
    errors.push("Manifest default anchor must be a nonnegative integer pair.");
  }
  for (const family of manifestFamilies(manifest)) {
    if (!family?.id) {
      errors.push("A family is missing its id.");
      continue;
    }
    if (seen.has(family.id)) errors.push(`Duplicate family id: ${family.id}.`);
    seen.add(family.id);
    if (!family.assets || !Object.keys(family.assets).length) errors.push(`${family.id} has no assets.`);
    if (Boolean(family.canvas) !== Boolean(family.anchor)) {
      errors.push(`${family.id} must declare both canvas and anchor or inherit both.`);
    }
    const geometry = familyGeometry(manifest, family);
    const geometryRequired = Object.values(family.artworkStatus || {})
      .some(status => status === "approved");
    if (geometryRequired && (!geometry.canvas || !geometry.anchor)) {
      errors.push(`${family.id} approved artwork requires a canvas and anchor.`);
    }
    if (
      geometry.canvas
      && (!validGeometryPair(geometry.canvas) || geometry.canvas.some(value => value < 1))
    ) {
      errors.push(`${family.id} canvas must be a positive integer pair.`);
    }
    if (
      geometry.anchor
      && geometry.canvas
      && (!validGeometryPair(geometry.anchor)
      || geometry.anchor[0] >= geometry.canvas[0]
      || geometry.anchor[1] >= geometry.canvas[1])
    ) {
      errors.push(`${family.id} anchor must be inside its family canvas.`);
    }
    if (!family.assets?.[family.fallbackState]) errors.push(`${family.id} fallback ${family.fallbackState} is unavailable.`);
    for (const state of Object.keys(family.assets || {})) {
      const status = family.artworkStatus?.[state] || "approved";
      if (!["pending", "candidate", "ready-to-register", "approved"].includes(status)) {
        errors.push(`${family.id}/${state} has invalid artwork status ${status}.`);
      }
    }
    for (const [alias, state] of Object.entries(family.aliases || {})) {
      if (!family.assets?.[state]) errors.push(`${family.id} alias ${alias} targets unavailable state ${state}.`);
    }
    for (const forbidden of ["placement", "statePlacements", "placementReview"]) {
      if (Object.hasOwn(family, forbidden)) {
        errors.push(`${family.id} uses forbidden legacy corrective field ${forbidden}.`);
      }
    }
  }
  return errors;
}

export function futureAssetFamily(manifest, familyId) {
  const normalizedId = normalizeState(familyId);
  return manifestFamilies(manifest).find(family => normalizeState(family.id) === normalizedId) || null;
}

export function futureAssetStateOptions(manifest, familyId) {
  const family = futureAssetFamily(manifest, familyId);
  if (!family) return [];
  return Object.keys(family.assets);
}

function stateMatch(family, value) {
  const normalized = normalizeState(value);
  if (!normalized) return null;
  const exact = Object.keys(family.assets).find(state => normalizeState(state) === normalized);
  if (exact) return exact;
  const alias = Object.keys(family.aliases || {}).find(name => normalizeState(name) === normalized);
  return alias ? family.aliases[alias] : null;
}

export function resolveFutureAsset(manifest, familyId, request = {}) {
  const family = futureAssetFamily(manifest, familyId);
  if (!family) {
    if (request.allowMissingFamily) return null;
    throw new RangeError(`Unknown asset family: ${familyId}.`);
  }
  const geometry = familyGeometry(manifest, family);

  const forcedProvided = request.forcedState !== undefined && request.forcedState !== null && request.forcedState !== "";
  if (forcedProvided) {
    const forced = stateMatch(family, request.forcedState);
    if (!forced) throw new RangeError(`Cannot force ${family.id} to unavailable state: ${request.forcedState}.`);
    return {
      familyId: family.id,
      state: forced,
      asset: family.assets[forced],
      footprint: family.footprint,
      canvas: geometry.canvas,
      anchor: geometry.anchor,
      artworkStatus: family.artworkStatus?.[forced] || "approved",
      lifecycle: family.lifecycle,
      operationalLayers: family.operationalLayers || [],
      source: "forcedState",
      fallbackUsed: false,
    };
  }

  const candidates = [
    ...(request.requestedState === undefined ? [] : [request.requestedState]),
    ...(request.candidateStates || []),
  ];
  for (let index = 0; index < candidates.length; index += 1) {
    const state = stateMatch(family, candidates[index]);
    if (!state) continue;
    return {
      familyId: family.id,
      state,
      asset: family.assets[state],
      footprint: family.footprint,
      canvas: geometry.canvas,
      anchor: geometry.anchor,
      artworkStatus: family.artworkStatus?.[state] || "approved",
      lifecycle: family.lifecycle,
      operationalLayers: family.operationalLayers || [],
      source: index === 0 && request.requestedState !== undefined ? "requestedState" : "candidateStates",
      fallbackUsed: false,
    };
  }

  if (request.allowFallback === false) return null;
  const state = family.fallbackState;
  return {
    familyId: family.id,
    state,
    asset: family.assets[state],
    footprint: family.footprint,
    canvas: geometry.canvas,
    anchor: geometry.anchor,
    artworkStatus: family.artworkStatus?.[state] || "approved",
    lifecycle: family.lifecycle,
    operationalLayers: family.operationalLayers || [],
    source: "familyFallback",
    fallbackUsed: true,
  };
}

export function resolveFutureAssetBatch(manifest, requests) {
  if (!Array.isArray(requests)) throw new TypeError("Asset batch requests must be an array.");
  return requests.map(request => resolveFutureAsset(manifest, request.familyId, request));
}
