const rule = (id, states, alpha = 1) => Object.freeze({
  id,
  states: Object.freeze(states),
  alpha,
});

export const FUTURE_OPERATIONAL_OVERLAY_RULES = Object.freeze({
  "battery-storage": Object.freeze([
    rule("renewable-grid/battery-storage/charge-indicators", ["baseline", "upgraded"]),
    rule("renewable-grid/battery-storage/fault-status", ["fault"]),
  ]),
  "coal-steam-plant": Object.freeze([
    rule("energy/coal/operational-steam", ["baseline", "active-retrofit"]),
    rule("energy/coal/conveyor", ["baseline", "polluting"]),
  ]),
  "compost-facility": Object.freeze([
    rule("water-waste/compost-facility/clean-steam", ["baseline", "upgraded"]),
  ]),
  "gas-combined-cycle": Object.freeze([
    rule("energy/gas-combined/exhaust", ["high-emissions-fault"]),
  ]),
  "geothermal-plant": Object.freeze([
    rule("renewable-grid/geothermal-plant/white-steam", ["baseline", "expanded"]),
  ]),
  "hazardous-waste-facility": Object.freeze([
    rule("water-waste/hazardous-waste-facility/warning", ["leak-damaged"]),
  ]),
  "hydro-powerhouse": Object.freeze([
    rule("renewable-grid/hydro-powerhouse/gate-water", ["baseline", "fish-passage-upgraded"]),
    rule("renewable-grid/hydro-powerhouse/spill", ["baseline"]),
  ]),
  landfill: Object.freeze([
    rule("water-waste/landfill/gas", ["baseline-active", "over-capacity", "capped"]),
  ]),
  "stormwater-pump-station": Object.freeze([
    rule("water-waste/stormwater-pump-station/pump-rotation", ["baseline", "upgraded"]),
    rule("water-waste/stormwater-pump-station/warning-beacon", ["offline"]),
  ]),
  "transmission-tower": Object.freeze([
    rule("renewable-grid/transmission-tower/fault-effects", ["damaged"]),
  ]),
  "wastewater-treatment": Object.freeze([
    rule("water-waste/wastewater-treatment/aeration", ["baseline", "polluting-overflow", "upgraded"]),
    rule("water-waste/wastewater-treatment/channel-flow", ["baseline", "polluting-overflow", "upgraded"]),
  ]),
  "wind-turbine": Object.freeze([
    rule("renewable-grid/wind-turbine/rotor", ["baseline"]),
  ]),
});

export function futureOperationalOverlayRequests(record) {
  if (!record?.familyId || !record?.state) return [];
  return (FUTURE_OPERATIONAL_OVERLAY_RULES[record.familyId] || [])
    .filter(candidate => candidate.states.includes(record.state))
    .map(candidate => ({ id: candidate.id, alpha: candidate.alpha }));
}
