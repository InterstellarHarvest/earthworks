import { selectEcologicalTransition } from "./ecological-autotile.js";
import { resolveRuntimeAsset } from "./runtime-asset-resolver.js";
import {
  RuntimeAssetRegistry,
  composeEcologicalSelection,
  preloadEcologicalSelection,
} from "./runtime-asset-registry.js";

const RUNTIME_MANIFEST = "./assets/data/runtime-assets.json";

function responseJson(response, source) {
  if (!response || ("ok" in response && !response.ok)) {
    throw new Error(`Failed to load runtime asset catalog: ${source}.`);
  }
  return response.json();
}

export class ProductionAssetRuntimeCore {
  constructor(options = {}) {
    this.registry = options.registry || new RuntimeAssetRegistry();
    this.mapSource = options.mapSource || (source => source);
    this.canvasFactory = options.canvasFactory;
    this.ecologicalCatalog = options.ecologicalCatalog || null;
    this.runtimeManifest = options.runtimeManifest || options.futureManifest || null;
    this.futureManifest = this.runtimeManifest;
    this.ecologicalSource = options.ecologicalSource || null;
    this.ecologicalDimensions = options.ecologicalDimensions || null;
    this.composites = new Map();
    this.pending = new Map();
    this.errors = new Map();
    this.loadPromise = null;
  }

  load(options = {}) {
    if (this.runtimeManifest) return Promise.resolve(this);
    if (this.loadPromise) return this.loadPromise;
    const fetchImpl = options.fetchImpl || globalThis.fetch;
    if (typeof fetchImpl !== "function") return Promise.reject(new Error("Runtime asset catalogs require fetch."));
    const runtimeSource = options.runtimeManifest || options.futureManifest || RUNTIME_MANIFEST;
    this.loadPromise = fetchImpl(runtimeSource)
      .then(response => responseJson(response, runtimeSource))
      .then(runtimeManifest => {
      if (runtimeManifest.runtimeEnabled !== true) {
        throw new Error(`Runtime asset catalog is not enabled: ${runtimeSource}.`);
      }
      this.runtimeManifest = runtimeManifest;
      this.futureManifest = runtimeManifest;
      return this;
    }).catch(error => {
      this.loadPromise = null;
      throw error;
    });
    return this.loadPromise;
  }

  ecologicalSelection(x, y, state) {
    if (!this.ecologicalCatalog || !this.ecologicalSource) return null;
    const source = (cellX, cellY) => {
      const dimensions = this.ecologicalDimensions;
      if (
        dimensions
        && (
          cellX < 0
          || cellY < 0
          || cellX >= dimensions.cols
          || cellY >= dimensions.rows
        )
      ) return null;
      return this.ecologicalSource(cellX, cellY, state);
    };
    return this.selectEcological(source, x, y, {
      scenarioSeed: "riverbend",
    });
  }

  selectEcological(source, x, y, options = {}) {
    if (!this.ecologicalCatalog) return null;
    return selectEcologicalTransition(this.ecologicalCatalog, source, x, y, {
      ...options,
      allowMissingFamily: true,
      allowMissingCondition: true,
    });
  }

  compositeKey(selection) {
    return selection.layers
      .map(layer => `${layer.compositeOperation}:${this.mapSource(layer.asset)}`)
      .join("|");
  }

  requestEcologicalComposite(selection) {
    const key = this.compositeKey(selection);
    if (this.composites.has(key) || this.pending.has(key) || this.errors.has(key)) return key;
    const promise = preloadEcologicalSelection(this.registry, selection, this.mapSource)
      .then(() => composeEcologicalSelection(this.registry, selection, {
        mapSource: this.mapSource,
        canvasFactory: this.canvasFactory,
      }))
      .then(composite => {
        this.composites.set(key, composite);
        this.pending.delete(key);
        return composite;
      })
      .catch(error => {
        this.errors.set(key, error);
        this.pending.delete(key);
        return null;
      });
    this.pending.set(key, promise);
    return key;
  }

  drawEcologicalSelection(context, selection, center) {
    if (!selection) return false;
    const key = this.requestEcologicalComposite(selection);
    const composite = this.composites.get(key);
    if (!composite) return false;
    const [authoringWidth, authoringHeight] = this.ecologicalCatalog.tileGeometry.authoringCanvas;
    const scale = selection.runtimeScale;
    const width = Math.round(authoringWidth * scale);
    const height = Math.round(authoringHeight * scale);
    const baselineOffset = this.ecologicalCatalog.tileGeometry.runtimeBaselineOffset;
    context.drawImage(
      composite,
      Math.round(center.x - width / 2),
      Math.round(center.y + baselineOffset - height),
      width,
      height,
    );
    return true;
  }

  drawEcologicalTile(context, x, y, state, center, time = 0) {
    return this.drawEcologicalSelection(
      context,
      this.ecologicalSelection(x, y, state),
      center,
      time,
    );
  }

  resolveFutureAsset(familyId, request = {}) {
    if (!this.runtimeManifest) throw new Error("The runtime asset manifest has not loaded.");
    return resolveRuntimeAsset(this.runtimeManifest, familyId, { ...request, kind: "structure" });
  }

  requestFutureAsset(familyId, request = {}) {
    const selection = this.resolveFutureAsset(familyId, request);
    if (!selection) return null;
    const source = this.mapSource(selection.productionPath);
    if (this.registry.status(source) === "unregistered") {
      this.registry.load(source).catch(error => this.errors.set(`future:${source}`, error));
    }
    return {
      ...selection,
      source,
      image: this.registry.image(source),
      status: this.registry.status(source),
      error: this.registry.error(source),
    };
  }

  requestAsset(familyId, request = {}) {
    if (!this.runtimeManifest) throw new Error("The runtime asset manifest has not loaded.");
    const selection = resolveRuntimeAsset(this.runtimeManifest, familyId, request);
    if (!selection) return null;
    const source = this.mapSource(selection.productionPath);
    if (this.registry.status(source) === "unregistered") {
      this.registry.load(source).catch(error => this.errors.set(`runtime:${source}`, error));
    }
    return {
      ...selection,
      source,
      image: this.registry.image(source),
      status: this.registry.status(source),
      error: this.registry.error(source),
    };
  }

  requestTerrainAsset(familyId, condition, options = {}) {
    return this.requestAsset(familyId, {
      ...options,
      kind: "terrain",
      requestedState: condition,
    });
  }

  requestElementAsset(familyId, state, options = {}) {
    return this.requestAsset(familyId, {
      ...options,
      kind: "element",
      requestedState: state,
    });
  }

  drawAsset(context, record, targetAnchor, scale, options = {}) {
    if (!record?.image) return false;
    const [anchorX, anchorY] = record.anchor;
    const [canvasWidth, canvasHeight] = record.canvas;
    const left = Math.round(targetAnchor.x - anchorX * scale);
    const top = Math.round(targetAnchor.y - anchorY * scale);
    const width = Math.round(canvasWidth * scale);
    const height = Math.round(canvasHeight * scale);
    context.save();
    context.imageSmoothingEnabled = false;
    context.globalAlpha *= options.alpha ?? 1;
    if (record.flipX || options.flipX) {
      context.translate(Math.round(targetAnchor.x), 0);
      context.scale(-1, 1);
      context.translate(-Math.round(targetAnchor.x), 0);
    }
    if (record.sourceRect) {
      context.drawImage(record.image, ...record.sourceRect, left, top, width, height);
    } else {
      context.drawImage(record.image, left, top, width, height);
    }
    context.restore();
    return true;
  }

  drawTerrainAsset(context, record, center, worldGeometry) {
    if (!record || !this.runtimeManifest) return false;
    const sourceWidth = this.runtimeManifest.tileGeometry.sourceTopDiamond[0];
    const scale = worldGeometry.tileW / sourceWidth;
    return this.drawAsset(context, record, {
      x: center.x,
      y: center.y + worldGeometry.tileH / 2,
    }, scale);
  }

  async settle() {
    while (this.pending.size) await Promise.all([...this.pending.values()]);
    return this;
  }
}
