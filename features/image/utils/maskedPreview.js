import { validRegionSet } from "../state/regions.js";

/** Replace complete regions with one opaque color; no source pixels are sampled. */
export function applyOpaqueMasks(context, regions, dimensions, color) {
  if (
    !context ||
    !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ||
    !validRegionSet(
      regions.map((region) => ({ ...region, price_minor: null })),
      dimensions,
    )
  )
    throw new Error("Invalid preview regions.");
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalAlpha = 1;
  context.globalCompositeOperation = "source-over";
  context.filter = "none";
  context.shadowBlur = 0;
  context.fillStyle = color;
  for (const region of regions) {
    const { x, y, width, height } = region.selection.rect;
    context.fillRect(x, y, width, height);
  }
  context.restore();
}

/** This owner-only simulation creates a new raster; it is not an access-control boundary. */
export async function makeMaskedPreview(source, regions) {
  const image = new window.Image();
  image.src = source.url;
  await image.decode();
  if (
    image.naturalWidth !== source.width ||
    image.naturalHeight !== source.height
  )
    throw new Error("The image dimensions changed.");
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot create a preview.");
  context.drawImage(image, 0, 0);
  const color = getComputedStyle(document.documentElement)
    .getPropertyValue("--background-inverse")
    .trim();
  applyOpaqueMasks(context, regions, source, color);
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("Unable to create the local preview.");
  return URL.createObjectURL(blob);
}
