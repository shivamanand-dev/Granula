import { validateDocument, validateSectionRanges } from "./blogDocument.js";

export function blogPublicationChecklist({ title, document, sections, revision, previewRevision, saved, pending, blocked, limits }) {
  let validDocument = false;
  try {
    validateDocument(document);
    validateSectionRanges(document, sections);
    validDocument = document.blocks.some((block) => block.runs.some((run) => run.text.trim()));
  } catch { /* Invalid saved documents cannot be published. */ }
  return [
    { label: "Article title is present", ok: typeof title === "string" && !!title.trim() && title.trim().length <= 160 },
    { label: "Saved document and premium ranges are valid", ok: validDocument },
    { label: "All premium sections have valid INR prices", ok: Array.isArray(sections) && sections.every((s) => s.currency === "INR" && Number.isSafeInteger(s.price_minor) && s.price_minor > 0 && (!limits || (s.price_minor >= limits.min && s.price_minor <= limits.max))) },
    { label: "Secure preview matches the current revision", ok: Number.isSafeInteger(revision) && revision > 0 && previewRevision === revision },
    { label: "Changes are saved and no operation is pending", ok: !!saved && !pending },
    { label: "No known synchronization or membership conflict", ok: !blocked },
  ];
}
