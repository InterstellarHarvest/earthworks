export const WORLD = { cols: 18, rows: 18, width: 1280, height: 720, tileW: 56, tileH: 28, originX: 640, originY: 112 };

export const BUILDINGS = [
  { id:"power-plant", kind:"powerPlant", name:"Riverbend Generating Station", x:10, y:11, w:2, h:2, description:"A 32 MW municipal gas plant. Recent complaints mention haze and unusually warm water downstream." },
  { id:"town-hall", kind:"townHall", name:"Riverbend Town Hall", x:4, y:10, description:"The consultant office, department advisors, town budget, and scenario objectives are managed here." },
  { id:"north-farm", kind:"farmstead", name:"Northbank Cooperative", x:3, y:4, description:"A productive cooperative growing corn and vegetables along the upper river valley." },
  { id:"market", kind:"market", name:"Riverside Market", x:5, y:8, description:"Local produce, shops, and weekend stalls generate tax and agricultural income." },
  { id:"school", kind:"school", name:"Riverbend Middle School", x:2, y:13, description:"A sensitive population center. The health department closely watches local air quality." },
  { id:"homes-west", kind:"homes", name:"Willow Street Homes", x:2, y:10, description:"A compact neighborhood downwind of the generating station during prevailing summer winds." },
  { id:"homes-east", kind:"homes", name:"Millbank Homes", x:6, y:12, description:"Homes near the riverfront. Water quality and tourism strongly affect this neighborhood." },
  { id:"waterfront", kind:"waterfront", name:"Old Mill Waterfront", x:7, y:10, description:"A small public promenade whose visitors and businesses depend on a healthy river." },
  { id:"substation", kind:"substation", name:"Regional Grid Intertie", x:15, y:8, description:"Imports electricity during shortages and exports up to 12 MW when Riverbend has a surplus." },
  { id:"solar-site", kind:"solarSite", name:"South Ridge Municipal Parcel", x:14, y:14, w:2, h:2, description:"A cleared brownfield with a completed grid study—suitable for a 10 MW solar farm." },
  { id:"wetland-site", kind:"wetlandSite", name:"Southbank Wetland", x:6, y:15, w:2, h:2, description:"A degraded floodplain wetland that once filtered runoff and supported river habitat." },
  { id:"treatment", kind:"treatment", name:"Municipal Water Works", x:10, y:7, description:"Treats drinking water for Riverbend. Intake sensors provide a second view of river conditions." }
];

const key = (x, y) => `${x},${y}`;
const roadCells = new Set([
  ...Array.from({ length: WORLD.cols }, (_, x) => key(x, 9)),
  ...[10, 11, 12, 13].map(y => key(3, y)),
  ...[10, 11].map(y => key(6, y)),
  ...[8, 9, 10].map(y => key(10, y)),
]);

export const isWaterCell = (x, y) => x === 8 || x === 9;
export const isRoadCell = (x, y) => roadCells.has(key(x, y));

const inRect = (x, y, left, top, right, bottom) => x >= left && x <= right && y >= top && y <= bottom;

export function terrainKind(x, y) {
  if (isWaterCell(x, y)) return "water";
  if (isRoadCell(x, y)) return "road";
  if (inRect(x, y, 1, 1, 6, 6)) return "farm";
  if (inRect(x, y, 10, 11, 12, 13) || inRect(x, y, 14, 14, 16, 16)) return "concrete";
  if (inRect(x, y, 6, 13, 7, 17)) return "wetland";
  return "grass";
}

export const BUILDING_RULES = {
  powerPlant: { on: ["concrete"], beside: ["water", "road"] },
  townHall: { on: ["grass"], beside: ["road"] },
  farmstead: { on: ["farm"] },
  market: { on: ["grass"], beside: ["road"] },
  school: { on: ["grass"], beside: ["road"] },
  homes: { on: ["grass"], beside: ["road"] },
  waterfront: { on: ["grass"], beside: ["water", "road"] },
  substation: { on: ["grass", "concrete"], beside: ["road"] },
  solarSite: { on: ["concrete"] },
  wetlandSite: { on: ["wetland"], beside: ["water"] },
  treatment: { on: ["grass", "concrete"], beside: ["water", "road"] },
  waterwheel: { on: ["water"] },
};

const footprint = building => Array.from({ length: building.w || 1 }, (_, dx) =>
  Array.from({ length: building.h || 1 }, (_, dy) => ({ x: building.x + dx, y: building.y + dy })),
).flat();

const neighbors = cells => cells.flatMap(({ x, y }) => [
  { x: x - 1, y }, { x: x + 1, y }, { x, y: y - 1 }, { x, y: y + 1 },
]);

export function placementIssue(building, buildings = BUILDINGS) {
  const rule = BUILDING_RULES[building.kind];
  if (!rule) return `No placement rule exists for ${building.kind}.`;
  const cells = footprint(building);
  if (cells.some(({ x, y }) => x < 0 || y < 0 || x >= WORLD.cols || y >= WORLD.rows)) return "The footprint extends beyond the map.";
  if (cells.some(({ x, y }) => !rule.on.includes(terrainKind(x, y)))) return `${building.name} requires ${rule.on.join(" or ")} terrain.`;
  for (const required of rule.beside || []) {
    if (!neighbors(cells).some(({ x, y }) => terrainKind(x, y) === required || (required === "road" && isRoadCell(x, y)))) return `${building.name} must be beside ${required}.`;
  }
  const occupied = new Set(cells.map(({ x, y }) => key(x, y)));
  const overlap = buildings.some(other => other.id !== building.id && footprint(other).some(({ x, y }) => occupied.has(key(x, y))));
  return overlap ? `${building.name} overlaps another building.` : null;
}

export const canPlaceBuilding = (building, buildings = BUILDINGS) => !placementIssue(building, buildings);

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
