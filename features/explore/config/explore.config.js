export const EXPLORE_CONFIG = Object.freeze({
  guestPostLimit: 9,
  initialPostCount: 9,
  postsPerLoad: 6,
  scrollThreshold: 300,
});

export const CONTENT_TYPES = Object.freeze([
  { id: "all", label: "All posts" },
  { id: "blog", label: "Blogs" },
  { id: "image", label: "Images" },
  { id: "video", label: "Videos", disabled: true },
  { id: "audio", label: "Audio", disabled: true },
]);

export const TOPICS = Object.freeze([
  "Design",
  "Technology",
  "Art",
  "Photography",
  "Nature",
  "Lifestyle",
  "Travel",
  "Education",
  "Architecture",
  "Productivity",
]);
