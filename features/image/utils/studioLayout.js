/** Distribute cards left to right so the first row fills every available column. */
export function groupStudioCards(items, columnCount) {
  const columns = Array.from({ length: columnCount }, () => []);
  items.forEach((item, index) => columns[index % columnCount].push(item));
  return columns;
}

const BREAKPOINTS = [650, 900, 1200];

export function subscribeToLayout(onChange) {
  const queries = BREAKPOINTS.map((width) =>
    window.matchMedia(`(max-width: ${width}px)`),
  );
  queries.forEach((query) => query.addEventListener("change", onChange));
  return () =>
    queries.forEach((query) => query.removeEventListener("change", onChange));
}

export function columnCount() {
  if (window.matchMedia("(max-width: 650px)").matches) return 1;
  if (window.matchMedia("(max-width: 900px)").matches) return 2;
  if (window.matchMedia("(max-width: 1200px)").matches) return 3;
  return 4;
}

export function serverColumnCount() {
  return 4;
}
