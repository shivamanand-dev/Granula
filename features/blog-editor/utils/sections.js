/** Validate the relationship between annotations and metadata without discarding document content. */
export function reconcileSections(index, sections) {
  const seen = new Set();
  const errors = [];
  const retained = [];
  for (const section of sections) {
    if (!section || typeof section.id !== "string" || !section.id) {
      errors.push("Invalid section identifier.");
      continue;
    }
    if (seen.has(section.id)) {
      errors.push(`Duplicate section identifier: ${section.id}`);
      continue;
    }
    seen.add(section.id);
    if (
      !Number.isSafeInteger(section.pricePaise) ||
      section.pricePaise <= 0 ||
      section.currency !== "INR"
    )
      errors.push(`Invalid price for section: ${section.id}`);
    if (index.has(section.id)) retained.push(section);
  }
  for (const id of index.keys())
    if (!seen.has(id)) errors.push(`Missing metadata for section: ${id}`);
  return { sections: retained, errors };
}

export function editSection(sections, id, changes) {
  if (!Number.isSafeInteger(changes.pricePaise) || changes.pricePaise <= 0)
    throw new Error("Invalid price.");
  if (!sections.some((section) => section.id === id))
    throw new Error("Section not found.");
  return sections.map((section) =>
    section.id === id ? { ...section, ...changes, id: section.id } : section,
  );
}
