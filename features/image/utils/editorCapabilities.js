export function editorCapabilities({
  status = "draft",
  firstPublishedAt = null,
} = {}) {
  const editable = status === "draft" && !firstPublishedAt;
  return Object.freeze({
    metadata: editable,
    replaceSource: editable,
    geometry: editable,
    deleteRegion: editable,
    ai: editable,
    price: ["draft", "published", "unpublished"].includes(status),
    preview: true,
    view: true,
  });
}
