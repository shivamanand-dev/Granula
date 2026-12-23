export const LIBRARY_CONFIG = Object.freeze({
  initialPostCount: 9,
  postsPerLoad: 6,
  scrollThreshold: 300,
});

export const LIBRARY_TYPES = Object.freeze([
  { id: "all", label: "All content" },
  { id: "blog", label: "Blogs" },
  { id: "image", label: "Images" },
  { id: "video", label: "Videos", disabled: true },
  { id: "audio", label: "Audio", disabled: true },
]);
