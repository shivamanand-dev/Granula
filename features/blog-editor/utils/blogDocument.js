const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS = new Set([
  "paragraph",
  "heading_1",
  "heading_2",
  "quote",
  "bullet_item",
  "ordered_item",
]);
const MARKS = new Set(["bold", "italic", "underline", "code"]);

export function sameTextSelection(a, b) {
  return (
    a?.kind === "text" &&
    b?.kind === "text" &&
    ["start", "end"].every(
      (side) =>
        a.range?.[side]?.block_id === b.range?.[side]?.block_id &&
        a.range?.[side]?.offset_utf16 === b.range?.[side]?.offset_utf16,
    )
  );
}

export function validateDocument(document) {
  if (!Array.isArray(document?.blocks))
    throw new Error("Invalid blog document.");
  const ids = new Set();
  for (const block of document.blocks) {
    if (
      !UUID.test(block.id || "") ||
      ids.has(block.id) ||
      !KINDS.has(block.kind) ||
      !Array.isArray(block.runs)
    )
      throw new Error("Invalid blog block.");
    ids.add(block.id);
    for (const run of block.runs)
      if (
        typeof run.text !== "string" ||
        !run.text.length ||
        /[\r\n]/.test(run.text) ||
        !Array.isArray(run.marks) ||
        new Set(run.marks).size !== run.marks.length ||
        run.marks.some((mark) => !MARKS.has(mark))
      )
        throw new Error("Unsupported text or formatting.");
  }
  return document;
}
function boundary(text, offset) {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > text.length)
    return false;
  if (offset === 0 || offset === text.length) return true;
  const before = text.charCodeAt(offset - 1),
    after = text.charCodeAt(offset);
  return !(
    before >= 0xd800 &&
    before <= 0xdbff &&
    after >= 0xdc00 &&
    after <= 0xdfff
  );
}
export function validateTextRange(document, range, { minimumWords = 0 } = {}) {
  validateDocument(document);
  const blocks = document.blocks;
  const start = blocks.findIndex(
    (block) => block.id === range?.start?.block_id,
  );
  const end = blocks.findIndex((block) => block.id === range?.end?.block_id);
  if (start < 0 || end < start)
    throw new Error("Selection references an invalid block.");
  const texts = blocks.map((block) =>
    block.runs.map((run) => run.text).join(""),
  );
  const a = range.start.offset_utf16,
    b = range.end.offset_utf16;
  if (
    !boundary(texts[start], a) ||
    !boundary(texts[end], b) ||
    (start === end && a >= b) ||
    (start !== end && (a === texts[start].length || b === 0))
  )
    throw new Error("Selection boundaries are invalid.");
  const selected =
    start === end
      ? texts[start].slice(a, b)
      : [
          texts[start].slice(a),
          ...texts.slice(start + 1, end),
          texts[end].slice(0, b),
        ].join("\n");
  if (!selected.trim()) throw new Error("Select non-empty text.");
  if (minimumWords && selected.trim().split(/\s+/u).length < minimumWords)
    throw new Error(`Select at least ${minimumWords} words.`);
  return { start, end, text: selected };
}
export function rangesOverlap(document, a, b) {
  const aRange = validateTextRange(document, a),
    bRange = validateTextRange(document, b);
  const compare = (i, offset, j, other) => (i === j ? offset - other : i - j);
  return (
    compare(
      aRange.start,
      a.start.offset_utf16,
      bRange.end,
      b.end.offset_utf16,
    ) < 0 &&
    compare(
      bRange.start,
      b.start.offset_utf16,
      aRange.end,
      a.end.offset_utf16,
    ) < 0
  );
}
export function validateSectionRanges(document, sections) {
  const seen = new Set();
  for (let index = 0; index < sections.length; index++) {
    const item = sections[index];
    if (
      !UUID.test(item.id || "") ||
      seen.has(item.id) ||
      item.selection?.kind !== "text"
    )
      throw new Error("Invalid section identity.");
    seen.add(item.id);
    validateTextRange(document, item.selection.range);
    if (
      sections
        .slice(0, index)
        .some((previous) =>
          rangesOverlap(
            document,
            previous.selection.range,
            item.selection.range,
          ),
        )
    )
      throw new Error("Premium sections overlap.");
  }
  return sections;
}

// Section marks may split equivalent formatting runs without changing the article.
export function sameBlogContent(a, b) {
  try {
    const normalize = (document) => validateDocument(document).blocks.map((block) => {
      const runs = [];
      for (const run of block.runs) {
        const marks = [...run.marks].sort();
        const previous = runs.at(-1);
        if (previous && JSON.stringify(previous.marks) === JSON.stringify(marks)) previous.text += run.text;
        else runs.push({ text: run.text, marks });
      }
      return { id: block.id, kind: block.kind, runs };
    });
    return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
  } catch { return false; }
}
