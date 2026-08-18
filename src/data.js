export const WORLD = { cols: 20, rows: 20, width: 1280, height: 800, tileW: 56, tileH: 31.9375, originX: 640, originY: 90 };
export const RIVER_COLUMNS = Object.freeze([9, 10]);
export const MAIN_ROAD_ROW = 10;

export const BUILDINGS = [
  { id:"power-plant", kind:"powerPlant", name:"Riverbend Generating Station", x:12, y:15, w:2, h:2, orientation:{ mode:"road-facing", roadEdge:"east", mirrorX:true }, description:"A 32 MW municipal gas plant on a hardened utility campus. A buried cooling-water line connects it to the river; recent complaints mention haze and unusually warm discharge." },
  { id:"town-hall", kind:"townHall", name:"Riverbend Town Hall", x:4, y:14, w:2, h:2, orientation:{ mode:"road-facing", roadEdge:"east", mirrorX:true }, description:"The consultant office, department advisors, town budget, and scenario objectives are managed here." },
  { id:"north-farm", kind:"farmstead", name:"Northbank Cooperative", x:3, y:3, w:2, h:2, description:"A productive cooperative growing corn and vegetables along the upper river valley." },
  { id:"market", kind:"market", name:"Riverside Market", x:17, y:4, w:2, h:2, description:"Local produce, shops, and weekend stalls generate tax and agricultural income from a dry civic plaza." },
  { id:"school", kind:"school", name:"Riverbend Middle School", x:1, y:17, w:2, h:2, orientation:{ mode:"road-facing", roadEdge:"east", mirrorX:true }, description:"A sensitive population center. The health department closely watches local air quality." },
  { id:"homes-west", kind:"homes", name:"Willow Street Homes", x:1, y:11, w:2, h:2, orientation:{ mode:"road-facing", roadEdge:"east", mirrorX:true }, description:"A compact neighborhood downwind of the generating station during prevailing summer winds." },
  { id:"homes-east", kind:"homes", name:"Millbank Homes", x:7, y:15, w:2, h:2, description:"Homes near the riverfront. Water quality and tourism strongly affect this neighborhood." },
  { id:"waterfront", kind:"waterfront", name:"Old Mill Waterfront", x:7, y:11, w:2, h:2, description:"A small public promenade whose visitors and businesses depend on a healthy river." },
  { id:"substation", kind:"substation", name:"Regional Grid Intertie", x:17, y:8, w:2, h:2, description:"Imports electricity during shortages and exports up to 12 MW when Riverbend has a surplus." },
  { id:"solar-site", kind:"solarSite", name:"South Ridge Municipal Parcel", x:17, y:16, w:2, h:2, description:"A cleared brownfield with a completed grid study—suitable for a 10 MW solar farm." },
  { id:"wetland-site", kind:"wetlandSite", name:"Southbank Wetland", x:7, y:18, w:2, h:2, description:"A degraded floodplain wetland that once filtered runoff and supported river habitat." },
  { id:"treatment", kind:"treatment", name:"Municipal Water Works", x:11, y:5, w:2, h:2, description:"Treats drinking water for Riverbend from a two-tile land facility beside the intake. Intake sensors provide a second view of river conditions." }
];

const key = (x, y) => `${x},${y}`;
const roadCells = new Set([
  ...Array.from({ length: WORLD.cols }, (_, x) => key(x, MAIN_ROAD_ROW)),
  ...[11, 12, 13, 14, 15, 16, 17, 18].map(y => key(3, y)),
  ...[11, 12, 13, 14, 15, 16].map(y => key(6, y)),
  ...[7, 8, 9].map(y => key(12, y)),
  ...Array.from({ length: WORLD.rows }, (_, y) => key(16, y)),
  ...[11, 12, 13, 14, 15, 16, 17].map(y => key(14, y)),
  key(15, 17),
]);

export const isWaterCell = (x, y) => RIVER_COLUMNS.includes(x);
export const isRoadCell = (x, y) => roadCells.has(key(x, y));

const inRect = (x, y, left, top, right, bottom) => x >= left && x <= right && y >= top && y <= bottom;

export function terrainKind(x, y) {
  if (isWaterCell(x, y)) return "water";
  if (isRoadCell(x, y)) return "road";
  if (inRect(x, y, 1, 1, 7, 7)) return "farm";
  if (inRect(x, y, 11, 14, 15, 18) || inRect(x, y, 16, 15, 19, 19)) return "concrete";
  if (inRect(x, y, 7, 18, 8, 19)) return "wetland";
  return "grass";
}

export const BUILDING_RULES = {
  powerPlant: { on: ["concrete"], beside: ["road"], near: [{ terrain: "water", distance: 4 }], clearance: 1 },
  townHall: { on: ["grass"], beside: ["road"] },
  farmstead: { on: ["farm"] },
  market: { on: ["grass"], beside: ["road"] },
  school: { on: ["grass"], beside: ["road"] },
  homes: { on: ["grass"], beside: ["road"] },
  waterfront: { on: ["grass"], beside: ["water", "road"] },
  substation: { on: ["grass", "concrete"], beside: ["road"] },
  solarSite: { on: ["concrete"], clearance: 1 },
  wetlandSite: { on: ["wetland"], beside: ["water"], mapMargin: 0 },
  treatment: { on: ["grass", "concrete"], beside: ["water", "road"] },
  waterwheel: { on: ["water"], mapMargin: 0 },
};

export const buildingFootprintCells = building => Array.from({ length: building.w || 1 }, (_, dx) =>
  Array.from({ length: building.h || 1 }, (_, dy) => ({ x: building.x + dx, y: building.y + dy })),
).flat();

const neighbors = cells => cells.flatMap(({ x, y }) => [
  { x: x - 1, y }, { x: x + 1, y }, { x, y: y - 1 }, { x, y: y + 1 },
]);

const cellDistance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

const expandedFootprint = (building, amount) => {
  const cells = buildingFootprintCells(building);
  const result = new Set();
  for (const cell of cells) {
    for (let dx = -amount; dx <= amount; dx += 1) {
      for (let dy = -amount; dy <= amount; dy += 1) result.add(key(cell.x + dx, cell.y + dy));
    }
  }
  return result;
};

export function placementIssue(building, buildings = BUILDINGS) {
  const rule = BUILDING_RULES[building.kind];
  if (!rule) return `No placement rule exists for ${building.kind}.`;
  const cells = buildingFootprintCells(building);
  if (cells.some(({ x, y }) => x < 0 || y < 0 || x >= WORLD.cols || y >= WORLD.rows)) return "The footprint extends beyond the map.";
  const mapMargin = rule.mapMargin ?? 1;
  if (cells.some(({ x, y }) =>
    x < mapMargin
    || y < mapMargin
    || x >= WORLD.cols - mapMargin
    || y >= WORLD.rows - mapMargin
  )) return `${building.name} requires a ${mapMargin}-tile map-edge setback.`;
  if (cells.some(({ x, y }) => !rule.on.includes(terrainKind(x, y)))) return `${building.name} requires ${rule.on.join(" or ")} terrain.`;
  for (const required of rule.beside || []) {
    if (!neighbors(cells).some(({ x, y }) => terrainKind(x, y) === required || (required === "road" && isRoadCell(x, y)))) return `${building.name} must be beside ${required}.`;
  }
  for (const required of rule.near || []) {
    const candidates = [];
    for (let y = 0; y < WORLD.rows; y += 1) {
      for (let x = 0; x < WORLD.cols; x += 1) if (terrainKind(x, y) === required.terrain) candidates.push({ x, y });
    }
    if (!cells.some(cell => candidates.some(candidate => cellDistance(cell, candidate) <= required.distance))) {
      return `${building.name} must be within ${required.distance} tiles of ${required.terrain}.`;
    }
  }
  const occupied = new Set(cells.map(({ x, y }) => key(x, y)));
  const overlap = buildings.some(other => other.id !== building.id && buildingFootprintCells(other).some(({ x, y }) => occupied.has(key(x, y))));
  if (overlap) return `${building.name} overlaps another building.`;
  if (rule.clearance) {
    const buffered = expandedFootprint(building, rule.clearance);
    const crowding = buildings.some(other => other.id !== building.id && buildingFootprintCells(other).some(({ x, y }) => buffered.has(key(x, y))));
    if (crowding) return `${building.name} needs ${rule.clearance} tile of operating clearance.`;
  }
  return null;
}

export const canPlaceBuilding = (building, buildings = BUILDINGS) => !placementIssue(building, buildings);

export const RIVERBEND_ELEMENT_RULES = Object.freeze({
  tree: Object.freeze({
    on: Object.freeze(["grass"]),
    excludesBuildings: true,
    mapMargin: 1,
  }),
  car: Object.freeze({ on: Object.freeze(["road"]) }),
  truck: Object.freeze({ on: Object.freeze(["road"]) }),
  tractor: Object.freeze({ on: Object.freeze(["farm"]) }),
  ferry: Object.freeze({ on: Object.freeze(["water"]) }),
});

export const TREE_PLACEMENTS = Object.freeze([
  Object.freeze({ id: "tree-northwest", kind: "tree", x: 1, y: 8, sprite: "deciduous", scale: 0.78 }),
  Object.freeze({ id: "tree-north-field-edge", kind: "tree", x: 6, y: 8, sprite: "conifer", scale: 0.7 }),
  Object.freeze({ id: "tree-river-meadow", kind: "tree", x: 8, y: 2, sprite: "deciduous", scale: 0.7 }),
  Object.freeze({ id: "tree-east-meadow-a", kind: "tree", x: 11, y: 2, sprite: "deciduous", scale: 0.78 }),
  Object.freeze({ id: "tree-east-meadow-b", kind: "tree", x: 14, y: 3, sprite: "deciduous", scale: 0.7 }),
  Object.freeze({ id: "tree-east-meadow-c", kind: "tree", x: 18, y: 7, sprite: "conifer", scale: 0.7 }),
  Object.freeze({ id: "tree-southwest", kind: "tree", x: 4, y: 18, sprite: "deciduous", scale: 0.78 }),
  Object.freeze({ id: "tree-southbank", kind: "tree", x: 6, y: 18, sprite: "deciduous", scale: 0.7 }),
  Object.freeze({ id: "tree-utility-edge", kind: "tree", x: 11, y: 13, sprite: "conifer", scale: 0.7 }),
  Object.freeze({ id: "tree-southeast", kind: "tree", x: 18, y: 13, sprite: "deciduous", scale: 0.78 }),
]);

export function buildingAtCell(x, y, buildings = BUILDINGS) {
  return buildings.find(building =>
    buildingFootprintCells(building).some(cell => cell.x === x && cell.y === y)) || null;
}

export function elementPlacementIssue(element, buildings = BUILDINGS) {
  const rule = RIVERBEND_ELEMENT_RULES[element.kind];
  if (!rule) return `No placement rule exists for ${element.kind}.`;
  if (
    !Number.isInteger(element.x)
    || !Number.isInteger(element.y)
    || element.x < 0
    || element.y < 0
    || element.x >= WORLD.cols
    || element.y >= WORLD.rows
  ) return `${element.id || element.kind} must occupy one whole in-bounds map cell.`;
  const terrain = terrainKind(element.x, element.y);
  if (!rule.on.includes(terrain)) return `${element.id || element.kind} requires ${rule.on.join(" or ")} terrain, not ${terrain}.`;
  const mapMargin = rule.mapMargin || 0;
  if (
    element.x < mapMargin
    || element.y < mapMargin
    || element.x >= WORLD.cols - mapMargin
    || element.y >= WORLD.rows - mapMargin
  ) return `${element.id || element.kind} requires a ${mapMargin}-tile map-edge setback.`;
  if (rule.excludesBuildings && buildingAtCell(element.x, element.y, buildings)) {
    return `${element.id || element.kind} overlaps a building lot.`;
  }
  return null;
}

const rectangleCells = (left, top, right, bottom, predicate = () => true) => {
  const cells = [];
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) if (predicate(x, y)) cells.push({ x, y });
  }
  return cells;
};

export const LAND_REGIONS = [
  {
    id: "river-corridor",
    kind: "river",
    name: "Riverbend River Corridor",
    cells: rectangleCells(RIVER_COLUMNS[0], 0, RIVER_COLUMNS[1], WORLD.rows - 1),
    description: "The river links drinking-water intake, plant cooling, habitat, recreation, and downstream communities. Its condition reflects several sources rather than one isolated site.",
  },
  {
    id: "northbank-fields",
    kind: "fields",
    name: "Northbank Fields",
    cells: rectangleCells(1, 1, 7, 7),
    description: "A continuous agricultural landscape whose soil, fertilizer timing, crop cover, and stream buffers influence both farm income and nutrient runoff.",
  },
  {
    id: "east-meadow",
    kind: "meadow",
    name: "East Meadow",
    cells: rectangleCells(11, 1, 19, 9, (x, y) => terrainKind(x, y) === "grass"),
    description: "Open municipal meadow and scattered woodland provide cooling shade, stormwater infiltration, habitat, and room for carefully planned public uses.",
  },
  {
    id: "energy-campus",
    kind: "industrial",
    name: "Municipal Energy Campus",
    cells: rectangleCells(11, 14, 15, 18, (x, y) => terrainKind(x, y) === "concrete"),
    description: "A hardened utility district with space reserved around heavy infrastructure for access, safety, drainage, and future pollution-control equipment.",
  },
  {
    id: "south-ridge",
    kind: "development",
    name: "South Ridge Energy Parcel",
    cells: rectangleCells(16, 15, 19, 19, (x, y) => terrainKind(x, y) === "concrete"),
    description: "A remediated brownfield set aside for clean-energy development. Reusing it avoids consuming productive farmland or intact habitat.",
  },
  {
    id: "southbank-wetland",
    kind: "wetland",
    name: "Southbank Wetland",
    cells: rectangleCells(7, 18, 8, 19),
    description: "A connected floodplain wetland that can slow stormwater, trap nutrients, reduce flood peaks, and provide habitat when restored.",
  },
];

const regionCellSets = new Map(LAND_REGIONS.map(region => [region.id, new Set(region.cells.map(cell => key(cell.x, cell.y)))]));

export const regionContains = (region, x, y) => regionCellSets.get(region.id)?.has(key(x, y)) || false;
export const regionAtTile = (x, y) => LAND_REGIONS.find(region => regionContains(region, x, y)) || null;

export const PROJECTS = {
  scrubber:{ name:"High-efficiency emissions controls", short:"Emissions retrofit", target:"power-plant", cost:3200000, days:45, description:"Replace the failed catalytic controls and modernize continuous emissions monitoring.", impact:"Cuts plant air pollutants about 76%; output is reduced during work.", advisor:"environment", requires:"testedAir" },
  cooling:{ name:"Closed-loop cooling retrofit", short:"Cooling retrofit", target:"power-plant", cost:4800000, days:60, description:"Replace once-through discharge with a recirculating cooling loop and heat exchanger.", impact:"Cuts thermal discharge about 84%; output is reduced during work.", advisor:"utilities", requires:"testedWater" },
  precisionFarm:{ name:"Precision nutrient program", short:"Farm nutrient plan", target:"north-farm", cost:900000, days:30, description:"Fund soil mapping, split fertilizer applications, and vegetated buffer strips.", impact:"Cuts nutrient runoff and gradually improves farm revenue.", advisor:"planning", requires:"testedFarm" },
  solarFarm:{ name:"South Ridge solar farm", short:"10 MW solar farm", target:"solar-site", cost:6400000, days:75, description:"Construct a 10 MW municipal solar array using a pre-approved clean-energy grant.", impact:"Produces clean power and can earn export revenue when supply exceeds demand.", advisor:"utilities" },
  wetlandRestoration:{ name:"Southbank wetland restoration", short:"Restore wetland", target:"wetland-site", cost:2400000, days:55, description:"Reconnect the floodplain, remove fill, and replant native wetland vegetation.", impact:"Speeds river recovery, filters nutrients, and supports ecotourism.", advisor:"environment", requiresAny:["testedWater","testedFarm"] }
};

export const ADVISORS = [
  { id:"environment", name:"Dr. Lena Ortiz", role:"Environmental Science", color:"#4f7651", skin:"#b96f4b", hair:"#32251f", jacket:"#3f6654" },
  { id:"utilities", name:"Samir Patel", role:"Utilities Engineering", color:"#46758a", skin:"#9d6044", hair:"#211d1b", jacket:"#315e73" },
  { id:"budget", name:"Mara Chen", role:"Budget Office", color:"#9a7540", skin:"#d29b72", hair:"#28201f", jacket:"#70512e" },
  { id:"health", name:"Dr. June Bell", role:"Public Health", color:"#8a5570", skin:"#6f4435", hair:"#17191d", jacket:"#774b64" },
  { id:"planning", name:"Eli Mercer", role:"Planning & Agriculture", color:"#7d6a3e", skin:"#d59a6f", hair:"#59402c", jacket:"#5f6741" },
  { id:"community", name:"Rosa Alvarez", role:"Community Liaison", color:"#8a5a47", skin:"#a85f42", hair:"#2b1b18", jacket:"#7a4739" }
];

export function initialState(){
  return {
    version:1,date:"2032-03-01",day:0,speed:0,funds:14800000,plantMode:"full",intro:false,
    activeProjects:[],completedProjects:[],stableDays:0,lowReliabilityDays:0,
    metrics:{air:47,river:38,nutrients:57,habitat:42,health:76,support:61,demand:24,local:32,imports:0,exports:8,reliability:100,plant:32,solar:0,emissions:74,thermal:64},
    ledger:{taxes:55000,agriculture:18000,tourism:5000,electricity:56640,civic:72000,plant:29184,imports:0,net:33456},
    flags:{testedAir:false,testedWater:false,testedFarm:false,completed:false,failed:false,unread:true,seen:["welcome","first-tests"]},
    messages:[
      {id:"welcome",advisor:"community",day:0,text:"Welcome to Riverbend. Fish are dying near the old mill, haze complaints are rising, and the council wants evidence before funding repairs."},
      {id:"first-tests",advisor:"environment",day:0,text:"Start with measurements. Test the generating station's air emissions and cooling-water discharge, then compare upstream farm runoff."}
    ],
    activity:["Consultant appointed by Riverbend Town Council.","Initial project reserve: $14.8 million."]
  };
}
