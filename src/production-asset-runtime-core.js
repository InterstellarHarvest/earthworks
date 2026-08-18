import { selectEcologicalTransition } from "./ecological-autotile.js";
import { configureCanvasImageSmoothing } from "./canvas-render-quality.js";
import { resolveRuntimeAsset } from "./runtime-asset-resolver.js";
import {
  RuntimeAssetRegistry,
  composeEcologicalSelection,
  preloadEcologicalSelection,
} from "./runtime-asset-registry.js";

const RUNTIME_MANIFEST = "./assets/data/runtime-assets.json";

// The approved road artwork was authored on a slightly skewed source face.
// This affine correction maps that measured face onto the canonical
// 512×292 isometric diamond at draw time without changing its canvas or anchor.
export const ROAD_FACE_AFFINE = Object.freeze([
  1.0385728749269183,
  0.03851583555549215,
  0.11316611290943579,
  1.0305588432415473,
  -36.41393471843942,
  -21.413692301110828,
]);

const normalizedQuarterTurns = value => ((Math.round(Number(value) || 0) % 4) + 4) % 4;

function isometricQuarterTurnMatrix(turns, width, height) {
  const turn = normalizedQuarterTurns(turns);
  if (turn === 1) return [0, height / width, -width / height, 0];
  if (turn === 2) return [-1, 0, 0, -1];
  if (turn === 3) return [0, -height / width, width / height, 0];
  return [1, 0, 0, 1];
}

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
    configureCanvasImageSmoothing(context);
    context.globalAlpha *= options.alpha ?? 1;
    if (options.affine) {
      context.translate(targetAnchor.x, targetAnchor.y);
      context.scale(scale, scale);
      context.translate(-anchorX, -anchorY);
      context.transform(...options.affine);
      if (record.sourceRect) {
        context.drawImage(record.image, ...record.sourceRect, 0, 0, canvasWidth, canvasHeight);
      } else {
        context.drawImage(record.image, 0, 0, canvasWidth, canvasHeight);
      }
      context.restore();
      return true;
    }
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

  drawTerrainTopRotation(context, record, targetAnchor, scale, quarterTurns) {
    const turns = normalizedQuarterTurns(quarterTurns);
    if (!turns) return;
    const geometry = this.runtimeManifest.tileGeometry;
    const [sourceWidth, sourceHeight] = geometry.sourceTopDiamond;
    const [anchorX, anchorY] = record.anchor;
    const sourceCenter = [geometry.sourceTopAnchor[0], geometry.sourceTopOffsetY + sourceHeight / 2];
    const matrix = isometricQuarterTurnMatrix(turns, sourceWidth / 2, sourceHeight / 2);
    const displayedWidth = sourceWidth * scale;
    const displayedHeight = sourceHeight * scale;
    const topCenterY = targetAnchor.y - displayedHeight / 2;

    context.save();
    configureCanvasImageSmoothing(context);
    context.beginPath();
    context.moveTo(targetAnchor.x, targetAnchor.y - displayedHeight);
    context.lineTo(targetAnchor.x + displayedWidth / 2, topCenterY);
    context.lineTo(targetAnchor.x, targetAnchor.y);
    context.lineTo(targetAnchor.x - displayedWidth / 2, topCenterY);
    context.closePath();
    context.clip();
    context.translate(targetAnchor.x, targetAnchor.y);
    context.scale(scale, scale);
    context.translate(-anchorX, -anchorY);
    context.translate(sourceCenter[0], sourceCenter[1]);
    context.transform(...matrix, 0, 0);
    context.translate(-sourceCenter[0], -sourceCenter[1]);
    context.drawImage(record.image, 0, 0, record.canvas[0], record.canvas[1]);
    context.restore();
  }

  drawTerrainAsset(context, record, center, worldGeometry, options = {}) {
    if (!record || !this.runtimeManifest) return false;
    const sourceWidth = this.runtimeManifest.tileGeometry.sourceTopDiamond[0];
    const sourceHeight = this.runtimeManifest.tileGeometry.sourceTopDiamond[1];
    const scale = worldGeometry.tileW / sourceWidth;
    const targetAnchor = {
      x: center.x,
      y: center.y + worldGeometry.tileH / 2,
    };
    if (options.topOnly) {
      const displayedWidth = sourceWidth * scale;
      const displayedHeight = sourceHeight * scale;
      context.save();
      context.beginPath();
      context.moveTo(targetAnchor.x, targetAnchor.y - displayedHeight);
      context.lineTo(targetAnchor.x + displayedWidth / 2, targetAnchor.y - displayedHeight / 2);
      context.lineTo(targetAnchor.x, targetAnchor.y);
      context.lineTo(targetAnchor.x - displayedWidth / 2, targetAnchor.y - displayedHeight / 2);
      context.closePath();
      context.clip();
    }
    const drawn = this.drawAsset(context, record, targetAnchor, scale, {
      affine: record.familyId === "road" ? ROAD_FACE_AFFINE : undefined,
    });
    if (options.topOnly) context.restore();
    if (drawn && record.familyId === "shore") {
      this.drawTerrainTopRotation(context, record, targetAnchor, scale, options.quarterTurns);
    }
    return drawn;
  }

  async settle() {
    while (this.pending.size) await Promise.all([...this.pending.values()]);
    return this;
  }
}
