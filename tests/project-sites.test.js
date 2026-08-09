import test from "node:test";
import assert from "node:assert/strict";
import { BUILDINGS, LAND_REGIONS, PROJECTS, initialState } from "../src/data.js";
import {
  buildingParticipatesInHitDetection,
  projectSiteForProject,
  projectSiteForRegion,
  projectSitePhase,
  projectSitePresentation,
} from "../src/project-sites.js";

const solarAnchor = BUILDINGS.find(building => building.id === "solar-site");
const wetlandAnchor = BUILDINGS.find(building => building.id === "wetland-site");

test("project construction targets are owned by their continuous landscape regions", () => {
  const expected = {
    solarFarm: { regionId: "south-ridge", buildingId: "solar-site" },
    wetlandRestoration: { regionId: "southbank-wetland", buildingId: "wetland-site" },
  };
  for (const [projectKind, target] of Object.entries(expected)) {
    const site = projectSiteForProject(projectKind);
    assert.equal(site.regionId, target.regionId);
    assert.equal(site.buildingId, target.buildingId);
    assert.equal(PROJECTS[projectKind].target, target.buildingId, "the hidden simulation anchor remains intact");
    assert.ok(LAND_REGIONS.some(region => region.id === target.regionId));
    assert.equal(projectSiteForRegion(target.regionId)?.projectKind, projectKind);
  }
});

test("idle and active project anchors cannot duplicate region hit detection", () => {
  const state = initialState();
  for (const [projectKind, anchor] of [["solarFarm", solarAnchor], ["wetlandRestoration", wetlandAnchor]]) {
    assert.equal(projectSitePhase(state, projectKind), "idle");
    assert.deepEqual(
      projectSitePresentation(state, projectKind),
      {
        ...projectSiteForProject(projectKind),
        phase: "idle",
        showConstructionEquipment: false,
        showCompletedAsset: false,
        showCompletedRegion: false,
        buildingInteractive: false,
      },
    );
    assert.equal(buildingParticipatesInHitDetection(anchor, state), false);
    state.activeProjects = [{ kind: projectKind, remaining: 10, started: state.date }];
    assert.equal(projectSitePhase(state, projectKind), "active");
    assert.equal(projectSitePresentation(state, projectKind).showConstructionEquipment, true);
    assert.equal(projectSitePresentation(state, projectKind).showCompletedAsset, false);
    assert.equal(buildingParticipatesInHitDetection(anchor, state), false);
    state.activeProjects = [];
  }
});

test("completion keeps wetland region-owned while allowing the solar facility to become a building", () => {
  const state = initialState();
  state.completedProjects.push("solarFarm", "wetlandRestoration");
  assert.equal(projectSitePresentation(state, "solarFarm").showCompletedAsset, true);
  assert.equal(projectSitePresentation(state, "solarFarm").showCompletedRegion, false);
  assert.equal(projectSitePresentation(state, "wetlandRestoration").showCompletedAsset, false);
  assert.equal(projectSitePresentation(state, "wetlandRestoration").showCompletedRegion, true);
  assert.equal(buildingParticipatesInHitDetection(solarAnchor, state), true);
  assert.equal(buildingParticipatesInHitDetection(wetlandAnchor, state), false);
});
