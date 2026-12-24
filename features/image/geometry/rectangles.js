export function validRect(rect, width, height) {
  if (
    !rect ||
    ![width, height].every(Number.isSafeInteger) ||
    width <= 0 ||
    height <= 0
  )
    return false;
  const { x, y, width: w, height: h } = rect;
  return (
    [x, y, w, h].every(Number.isSafeInteger) &&
    x >= 0 &&
    y >= 0 &&
    w > 0 &&
    h > 0 &&
    w <= width - x &&
    h <= height - y
  );
}
export function overlaps(a, b) {
  return (
    Math.max(a.x, b.x) < Math.min(a.x + a.width, b.x + b.width) &&
    Math.max(a.y, b.y) < Math.min(a.y + a.height, b.y + b.height)
  );
}

export function moveRect(rect, dx, dy) {
  return { ...rect, x: rect.x + dx, y: rect.y + dy };
}

export function resizeRect(rect, dx, dy, corner) {
  const left = rect.x + (corner.includes("w") ? dx : 0);
  const top = rect.y + (corner.includes("n") ? dy : 0);
  const right = rect.x + rect.width + (corner.includes("e") ? dx : 0);
  const bottom = rect.y + rect.height + (corner.includes("s") ? dy : 0);
  return { x: left, y: top, width: right - left, height: bottom - top };
}
export function mapDrag(start, end, frame, width, height) {
  if (
    ![
      start?.x,
      start?.y,
      end?.x,
      end?.y,
      frame?.left,
      frame?.top,
      frame?.width,
      frame?.height,
    ].every(Number.isFinite) ||
    frame.width <= 0 ||
    frame.height <= 0 ||
    ![width, height].every(Number.isSafeInteger) ||
    width <= 0 ||
    height <= 0 ||
    start.x === end.x ||
    start.y === end.y ||
    start.x < frame.left ||
    start.x > frame.left + frame.width ||
    start.y < frame.top ||
    start.y > frame.top + frame.height ||
    end.x < frame.left ||
    end.x > frame.left + frame.width ||
    end.y < frame.top ||
    end.y > frame.top + frame.height
  )
    return null;
  const clamp = (value, max) => Math.max(0, Math.min(max, value));
  const a = {
    x: ((start.x - frame.left) * width) / frame.width,
    y: ((start.y - frame.top) * height) / frame.height,
  };
  const b = {
    x: ((end.x - frame.left) * width) / frame.width,
    y: ((end.y - frame.top) * height) / frame.height,
  };
  const x = clamp(Math.floor(Math.min(a.x, b.x)), width);
  const y = clamp(Math.floor(Math.min(a.y, b.y)), height);
  const right = clamp(Math.ceil(Math.max(a.x, b.x)), width);
  const bottom = clamp(Math.ceil(Math.max(a.y, b.y)), height);
  const rect = { x, y, width: right - x, height: bottom - y };
  return validRect(rect, width, height) ? rect : null;
}
export function allowedRect(rect, regions, size, ignoreId = null) {
  return (
    validRect(rect, size.width, size.height) &&
    !regions.some(
      (region) =>
        region.localId !== ignoreId &&
        (!region.selection?.rect || overlaps(rect, region.selection.rect)),
    )
  );
}
