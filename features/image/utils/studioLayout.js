/** Distribute cards left to right so the first row fills every available column. */
export function groupStudioCards(items, columnCount) {
  const columns = Array.from({ length: columnCount }, () => []);
  items.forEach((item, index) => columns[index % columnCount].push(item));
  return columns;
}
