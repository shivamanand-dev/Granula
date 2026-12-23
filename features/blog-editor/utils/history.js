/** In-memory snapshots keep document annotations and external section metadata together. */
export function createDocumentHistory(editor, initialSections = []) {
  let sections = structuredClone(initialSections);
  let entries = [
    { state: editor.getEditorState(), sections: structuredClone(sections) },
  ];
  let position = 0;
  function record(nextSections = sections) {
    sections = structuredClone(nextSections);
    entries = entries.slice(0, position + 1);
    entries.push({
      state: editor.getEditorState(),
      sections: structuredClone(sections),
    });
    position = entries.length - 1;
    return structuredClone(sections);
  }
  function restore(index) {
    if (index < 0 || index >= entries.length) return null;
    position = index;
    editor.setEditorState(entries[position].state);
    sections = structuredClone(entries[position].sections);
    return structuredClone(sections);
  }
  return {
    record,
    undo: () => restore(position - 1),
    redo: () => restore(position + 1),
    sections: () => structuredClone(sections),
  };
}
