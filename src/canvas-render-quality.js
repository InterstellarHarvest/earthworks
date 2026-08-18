export const CANVAS_RENDER_QUALITY = Object.freeze({
  pixelated: "pixelated",
  smoothHiDpi: "smooth-hidpi",
});

export function canvasRenderQuality(context) {
  return context?.canvas?.dataset?.renderQuality === CANVAS_RENDER_QUALITY.smoothHiDpi
    ? CANVAS_RENDER_QUALITY.smoothHiDpi
    : CANVAS_RENDER_QUALITY.pixelated;
}

export function configureCanvasImageSmoothing(context) {
  if (!context) return false;
  const smooth = canvasRenderQuality(context) === CANVAS_RENDER_QUALITY.smoothHiDpi;
  context.imageSmoothingEnabled = smooth;
  if (smooth && "imageSmoothingQuality" in context) context.imageSmoothingQuality = "high";
  return smooth;
}

export function configureCanvasFrame(context) {
  const smooth = configureCanvasImageSmoothing(context);
  const requestedScale = Number(context?.canvas?.dataset?.backingScale);
  const backingScale = smooth && Number.isFinite(requestedScale) && requestedScale > 0
    ? requestedScale
    : 1;
  context?.setTransform?.(backingScale, 0, 0, backingScale, 0, 0);
  return { smooth, backingScale };
}
