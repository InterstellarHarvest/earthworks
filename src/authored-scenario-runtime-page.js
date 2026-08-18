import {
  authoredObjectAt,
  authoredObjectPlacement,
  authoredRuntimeAssetPlacement,
  preloadAuthoredScenarioAssets,
  renderAuthoredScenario,
} from "./authored-scenario-renderer.js";
import {
  authoredScenarioRuntimeStatus,
  loadAuthoredScenarioRuntime,
} from "./authored-scenario-runtime-catalog.js";
import { loadMotionOverlayDefaults } from "./motion-overlays.js";
import {
  loadProductionAssetRuntime,
  productionAssetRuntime,
} from "./production-asset-runtime.js";

export async function mountAuthoredScenarioRuntimePage(scenarioId, options = {}) {
  const root = options.root || document;
  const canvas = root.querySelector("#map");
  const status = root.querySelector("#status");
  const controls = root.querySelector(".controls");
  const transparentPreviewBackdrop = new URLSearchParams(globalThis.location?.search || "").get("ui-preview") === "map";
  if (!canvas || !status || !controls) throw new Error("Authored scenario runtime page requires #map, #status, and .controls.");

  status.textContent = "Loading scenario and production catalogs…";
  const [runtime] = await Promise.all([
    loadAuthoredScenarioRuntime(scenarioId),
    loadMotionOverlayDefaults(),
    loadProductionAssetRuntime(),
  ]);
  canvas.width = runtime.document.world.width;
  canvas.height = runtime.document.world.height;
  const context = canvas.getContext("2d");
  await Promise.all([
    preloadAuthoredScenarioAssets(runtime.document, runtime.states.initial, productionAssetRuntime, runtime.adapter),
    preloadAuthoredScenarioAssets(runtime.document, runtime.states.recovered, productionAssetRuntime, runtime.adapter),
  ]);

  let selected = new URL(location.href).searchParams.get("state") === "recovered" ? "recovered" : "initial";
  let selectedObjectId = null;
  const resolvedObjectPlacement = (object, state) => {
    const request = runtime.adapter.structuralStateRequest(runtime.document, state, object);
    const record = productionAssetRuntime.requestFutureAsset(object.assetFamily, request);
    return record?.anchor
      ? authoredRuntimeAssetPlacement(runtime.document, object, record)
      : authoredObjectPlacement(runtime.document, object);
  };
  const reducedMotionQuery = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
  let reducedMotion = reducedMotionQuery?.matches || false;
  const syncMotionPreference = event => {
    reducedMotion = event?.matches ?? reducedMotionQuery?.matches ?? false;
    canvas.dataset.reducedMotion = String(reducedMotion);
  };
  reducedMotionQuery?.addEventListener?.("change", syncMotionPreference);
  syncMotionPreference();
  const updateButtons = () => {
    root.querySelectorAll("[data-state]").forEach(button =>
      button.classList.toggle("active", button.dataset.state === selected));
  };
  controls.addEventListener("click", event => {
    const button = event.target.closest("[data-state]");
    if (!button) return;
    selected = button.dataset.state;
    updateButtons();
  });
  updateButtons();

  let frameRequest = null;
  const frame = time => {
    const state = runtime.states[selected];
    const report = renderAuthoredScenario(
      context,
      runtime.document,
      state,
      productionAssetRuntime,
      reducedMotion ? 0 : time,
      { ...runtime.adapter, selectedObjectId, transparentBackdrop: transparentPreviewBackdrop },
    );
    status.textContent = authoredScenarioRuntimeStatus(
      runtime,
      selected,
      report,
      [...productionAssetRuntime.registry.records.values()].filter(record => record.status === "ready").length,
      productionAssetRuntime.errors.size,
    );
    frameRequest = requestAnimationFrame(frame);
  };
  frameRequest = requestAnimationFrame(frame);

  return {
    ...runtime,
    get selected() {
      return selected;
    },
    get selectedObjectId() {
      return selectedObjectId;
    },
    setSelectedObject(objectId) {
      if (objectId !== null && !runtime.document.objects.some(object => object.id === objectId)) {
        throw new RangeError(`Unknown authored scenario object: ${objectId}`);
      }
      selectedObjectId = objectId;
      return selectedObjectId;
    },
    objectAt(canvasX, canvasY, state = runtime.states[selected]) {
      return authoredObjectAt(
        runtime.document,
        canvasX,
        canvasY,
        runtime.document.objects,
        {
          placementForObject: object => resolvedObjectPlacement(object, state),
        },
      );
    },
    stop() {
      if (frameRequest !== null) cancelAnimationFrame(frameRequest);
      reducedMotionQuery?.removeEventListener?.("change", syncMotionPreference);
    },
  };
}
