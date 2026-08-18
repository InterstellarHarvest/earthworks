const DIRECTIONS = [
  ["north", 0, -1],
  ["east", 1, 0],
  ["south", 0, 1],
  ["west", -1, 0],
];

function normalizeCell(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string") {
    const separator = value.indexOf(":");
    return separator === -1
      ? { family: value, condition: null }
      : { family: value.slice(0, separator), condition: value.slice(separator + 1) };
  }
  if (typeof value === "object" && value.family) {
    return { family: String(value.family), condition: value.condition === undefined ? null : String(value.condition) };
  }
  throw new TypeError("Ecological cells must be null, a family[:condition] string, or a { family, condition } object.");
}

function sourceDimensions(source) {
  if (!Array.isArray(source)) return null;
  return {
    rows: source.length,
    cols: source.reduce((maximum, row) => Math.max(maximum, Array.isArray(row) ? row.length : 0), 0),
  };
}

function cellAt(source, x, y) {
  if (typeof source === "function") return normalizeCell(source(x, y));
  if (!Array.isArray(source) || y < 0 || x < 0 || y >= source.length || !Array.isArray(source[y]) || x >= source[y].length) {
    return null;
  }
  return normalizeCell(source[y][x]);
}

function sameCell(source, x, y, target) {
  const candidate = cellAt(source, x, y);
  return candidate?.family === target.family && candidate?.condition === target.condition;
}

function hash(value) {
  let result = 2166136261;
  for (const character of String(value)) {
    result ^= character.charCodeAt(0);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

function catalogFamily(catalog, id) {
  return catalog?.families?.find(family => family.id === id) || null;
}

function normalizeAssetRoot(value) {
  const root = String(value || "assets/sprites/terrain").replace(/\/+$/, "");
  if (!root) throw new TypeError("Ecological asset root must not be empty.");
  return root;
}

export function ecologicalCardinalMask(source, x, y) {
  const target = cellAt(source, x, y);
  if (!target) return 0;
  return DIRECTIONS.reduce((mask, [direction, dx, dy]) =>
    sameCell(source, x + dx, y + dy, target) ? mask | directionBit(direction) : mask, 0);
}

function directionBit(direction) {
  return { north: 1, east: 2, south: 4, west: 8 }[direction];
}

export function ecologicalInsideCorners(catalog, source, x, y) {
  const target = cellAt(source, x, y);
  if (!target) return [];
  const family = catalogFamily(catalog, target.family);
  // Roads are a complete-diamond network surface. Diagonal terrain cutouts
  // remove their upper corners at bends and junctions, producing a narrowed,
  // jagged carriageway underneath otherwise-correct procedural markings.
  if ([
    "surface-with-separated-network-overlays",
    "baked-connected-edge-topologies",
  ].includes(family?.topologyMode)) return [];
  return catalog.insideCornerOverlays
    .filter(corner => {
      const [first, second] = corner.adjacentCardinals;
      const firstDirection = DIRECTIONS.find(([name]) => name === first);
      const secondDirection = DIRECTIONS.find(([name]) => name === second);
      return sameCell(source, x + firstDirection[1], y + firstDirection[2], target)
        && sameCell(source, x + secondDirection[1], y + secondDirection[2], target)
        && !sameCell(source, x + corner.diagonalDelta[0], y + corner.diagonalDelta[1], target);
    })
    .map(corner => corner.slug);
}

export function selectEcologicalTransition(catalog, source, x, y, options = {}) {
  const target = cellAt(source, x, y);
  if (!target) return null;
  const family = catalogFamily(catalog, target.family);
  if (!family) {
    if (options.allowMissingFamily) return null;
    throw new RangeError(`Unknown ecological family: ${target.family}.`);
  }
  const availableConditions = family.reviewConditions || family.conditions;
  if (!Array.isArray(availableConditions)) {
    throw new TypeError(`Ecological family ${family.id} has no condition catalog.`);
  }
  const condition = target.condition || family.firstReviewCondition;
  if (!availableConditions.includes(condition)) {
    if (options.allowMissingCondition) return null;
    throw new RangeError(`Unavailable ecological condition: ${family.id}/${condition}.`);
  }
  const mask = ecologicalCardinalMask(source, x, y);
  const primary = catalog.primaryMasks.find(item => item.mask === mask);
  if (!primary) throw new RangeError(`No ecological primary mask exists for ${mask}.`);
  const maximum = primary.class === "center"
    ? catalog.fileContract.minimumCenterVariantCount
    : catalog.fileContract.minimumPrimaryVariantCount;
  const variant = 1 + hash(`${options.scenarioSeed ?? 0}:${family.id}:${condition}:${x}:${y}`) % maximum;
  const root = `${normalizeAssetRoot(options.assetRoot)}/${family.id}/${condition}`;
  const corners = ecologicalInsideCorners(catalog, source, x, y);
  return {
    family: family.id,
    condition,
    x,
    y,
    mask,
    slug: primary.slug,
    topologyClass: primary.class,
    variant,
    anchor: catalog.tileGeometry.anchor,
    runtimeScale: catalog.tileGeometry.runtimeScale,
    primaryAsset: `${root}/${primary.slug}-v${variant}.png`,
    insideCorners: corners,
    layers: [
      { asset: `${root}/${primary.slug}-v${variant}.png`, compositeOperation: "source-over" },
      ...corners.flatMap(slug => [
        { asset: `${root}/inside-corners/${slug}-erase.png`, compositeOperation: "destination-out" },
        { asset: `${root}/inside-corners/${slug}-edge.png`, compositeOperation: "source-over" },
      ]),
    ],
  };
}

export function ecologicalTransitionDrawPlan(catalog, source, options = {}) {
  const dimensions = options.dimensions || sourceDimensions(source);
  if (!dimensions) throw new TypeError("Function-backed ecological sources require explicit { rows, cols } dimensions.");
  const plan = [];
  for (let y = 0; y < dimensions.rows; y += 1) {
    for (let x = 0; x < dimensions.cols; x += 1) {
      const selection = selectEcologicalTransition(catalog, source, x, y, {
        ...options,
        allowMissingFamily: true,
        allowMissingCondition: true,
      });
      if (selection) plan.push(selection);
    }
  }
  return plan.sort((a, b) => a.x + a.y - (b.x + b.y) || a.y - b.y || a.x - b.x);
}
