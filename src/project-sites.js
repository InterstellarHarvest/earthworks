export const PROJECT_SITES = {
  solarFarm: {
    projectKind: "solarFarm",
    regionId: "south-ridge",
    buildingId: "solar-site",
    completionMode: "building",
    completedBuildingInteractive: true,
  },
  wetlandRestoration: {
    projectKind: "wetlandRestoration",
    regionId: "southbank-wetland",
    buildingId: "wetland-site",
    completionMode: "region",
    completedBuildingInteractive: false,
  },
};

export const projectSiteForProject = projectKind => PROJECT_SITES[projectKind] || null;

export const projectSiteForRegion = regionId =>
  Object.values(PROJECT_SITES).find(site => site.regionId === regionId) || null;

export const projectSiteForBuilding = buildingId =>
  Object.values(PROJECT_SITES).find(site => site.buildingId === buildingId) || null;

export function projectSitePhase(state, projectKind) {
  if (state.completedProjects.includes(projectKind)) return "complete";
  if (state.activeProjects.some(project => project.kind === projectKind)) return "active";
  return "idle";
}

export function projectSitePresentation(state, projectKind) {
  const site = projectSiteForProject(projectKind);
  if (!site) return null;
  const phase = projectSitePhase(state, projectKind);
  return {
    ...site,
    phase,
    showConstructionEquipment: phase === "active",
    showCompletedAsset: phase === "complete" && site.completionMode === "building",
    showCompletedRegion: phase === "complete" && site.completionMode === "region",
    buildingInteractive: phase === "complete" && site.completedBuildingInteractive,
  };
}

export function buildingParticipatesInHitDetection(building, state) {
  const site = projectSiteForBuilding(building.id);
  return site ? projectSitePresentation(state, site.projectKind).buildingInteractive : true;
}
