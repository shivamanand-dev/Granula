/** Position a floating tooltip inside the viewport, preferring below the anchor. */
export function tooltipPosition(anchor, size, viewport) {
  const margin = 8;
  const gap = 10;
  const maxLeft = Math.max(margin, viewport.width - size.width - margin);
  const left = Math.min(
    maxLeft,
    Math.max(margin, anchor.left + anchor.width / 2 - size.width / 2),
  );
  const below = anchor.bottom + gap;
  const above = anchor.top - size.height - gap;
  const placement =
    below + size.height <= viewport.height - margin || above < margin
      ? "below"
      : "above";
  const top = Math.max(
    margin,
    Math.min(
      viewport.height - size.height - margin,
      placement === "below" ? below : above,
    ),
  );
  const pointer = Math.max(
    10,
    Math.min(size.width - 10, anchor.left + anchor.width / 2 - left),
  );
  return { left, top, pointer, placement };
}
