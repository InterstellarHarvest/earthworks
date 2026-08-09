const size = value => Math.max(1, Number(value) || 1);

export function isometricFootprint(project, object, geometry) {
  if (typeof project !== "function") throw new TypeError("Isometric footprint projection requires a project function.");
  if (!object) throw new TypeError("Isometric footprint projection requires an object.");
  const width = size(object.w);
  const height = size(object.h);
  const topCenter = project(object.x, object.y);
  const rightCenter = project(object.x + width - 1, object.y);
  const bottomCenter = project(object.x + width - 1, object.y + height - 1);
  const leftCenter = project(object.x, object.y + height - 1);
  return [
    { x: topCenter.x, y: topCenter.y - geometry.tileH / 2 },
    { x: rightCenter.x + geometry.tileW / 2, y: rightCenter.y },
    { x: bottomCenter.x, y: bottomCenter.y + geometry.tileH / 2 },
    { x: leftCenter.x - geometry.tileW / 2, y: leftCenter.y },
  ];
}

export function isometricFootprintPlacement(project, object, geometry, options = {}) {
  if (typeof project !== "function") throw new TypeError("Isometric footprint placement requires a project function.");
  if (!object) throw new TypeError("Isometric footprint placement requires an object.");
  const width = size(object.w);
  const height = size(object.h);
  const center = project(
    object.x + (width - 1) / 2,
    object.y + (height - 1) / 2,
  );
  const footprintBottom = project(
    object.x + width - 1,
    object.y + height - 1,
  );
  return {
    center,
    footprintBottom,
    anchorX: center.x + Number(options.xOffset || 0),
    baseline: footprintBottom.y + geometry.tileH / 2 + Number(options.baselineOffset || 0),
    footprint: isometricFootprint(project, object, geometry),
  };
}

export function drawGroundContainedSprite(
  context,
  image,
  placement,
  footprint,
  groundBandTop,
  options = {},
) {
  const nativeWidth = image.naturalWidth;
  const nativeHeight = image.naturalHeight;
  const left = Math.round(placement.anchorX - nativeWidth * placement.scale / 2);
  const top = Math.round(placement.baseline - nativeHeight * placement.scale);
  const width = Math.round(nativeWidth * placement.scale);
  const height = Math.round(nativeHeight * placement.scale);
  const band = Math.max(0, Math.min(nativeHeight, Number(groundBandTop)));
  const alpha = Number.isFinite(options.alpha) ? options.alpha : 1;
  context.save();
  context.globalAlpha *= alpha;
  if (options.flip) {
    context.translate(Math.round(placement.anchorX), 0);
    context.scale(-1, 1);
    context.translate(-Math.round(placement.anchorX), 0);
  }
  if (!Number.isFinite(band) || band <= 0 || band >= nativeHeight) {
    context.drawImage(image, left, top, width, height);
    context.restore();
    return;
  }

  const upperHeight = Math.round(band * placement.scale);
  if (upperHeight > 0) {
    context.drawImage(
      image,
      0,
      0,
      nativeWidth,
      band,
      left,
      top,
      width,
      upperHeight,
    );
  }
  context.save();
  context.beginPath();
  context.moveTo(footprint[0].x, footprint[0].y);
  for (const point of footprint.slice(1)) context.lineTo(point.x, point.y);
  context.closePath();
  context.clip();
  context.drawImage(
    image,
    0,
    band,
    nativeWidth,
    nativeHeight - band,
    left,
    top + upperHeight,
    width,
    height - upperHeight,
  );
  context.restore();
  context.restore();
}
