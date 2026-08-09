const defaultImageLoader = source => new Promise((resolve, reject) => {
  if (typeof Image === "undefined") {
    reject(new Error("No browser Image implementation is available."));
    return;
  }
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error(`Failed to load sprite: ${source}.`));
  image.src = source;
});

const defaultCanvasFactory = (width, height) => {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height);
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  throw new Error("No canvas implementation is available.");
};

export class RuntimeAssetRegistry {
  constructor(options = {}) {
    this.loadImage = options.loadImage || defaultImageLoader;
    this.records = new Map();
  }

  load(source) {
    if (!source) return Promise.reject(new TypeError("Sprite source is required."));
    const existing = this.records.get(source);
    if (existing) return existing.promise;
    const record = { source, status: "loading", image: null, error: null, promise: null };
    record.promise = Promise.resolve()
      .then(() => this.loadImage(source))
      .then(image => {
        record.image = image;
        record.status = "ready";
        return image;
      })
      .catch(error => {
        record.error = error;
        record.status = "error";
        throw error;
      });
    this.records.set(source, record);
    return record.promise;
  }

  loadMany(sources) {
    return Promise.all([...new Set(sources.filter(Boolean))].map(source => this.load(source)));
  }

  image(source) {
    return this.records.get(source)?.image || null;
  }

  status(source) {
    return this.records.get(source)?.status || "unregistered";
  }

  error(source) {
    return this.records.get(source)?.error || null;
  }

  clear() {
    this.records.clear();
  }
}

export function futureManifestAssetPaths(manifest) {
  return manifest.families.flatMap(family => Object.values(family.assets)).filter(Boolean);
}

export function ecologicalSelectionAssetPaths(selection) {
  return selection.layers.map(layer => layer.asset);
}

export async function preloadEcologicalSelection(registry, selection, mapSource = source => source) {
  const sources = ecologicalSelectionAssetPaths(selection).map(mapSource);
  await registry.loadMany(sources);
  return sources;
}

export function composeEcologicalSelection(registry, selection, options = {}) {
  const mapSource = options.mapSource || (source => source);
  const [width, height] = options.canvas || [128, 112];
  const canvas = (options.canvasFactory || defaultCanvasFactory)(width, height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Ecological composition requires a 2D canvas context.");
  context.imageSmoothingEnabled = false;
  context.clearRect(0, 0, width, height);
  for (const layer of selection.layers) {
    const source = mapSource(layer.asset);
    const image = registry.image(source);
    if (!image) throw new Error(`Ecological layer is not loaded: ${source}.`);
    context.globalCompositeOperation = layer.compositeOperation;
    context.drawImage(image, 0, 0, width, height);
  }
  context.globalCompositeOperation = "source-over";
  return canvas;
}
