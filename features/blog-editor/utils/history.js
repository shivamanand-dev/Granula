import { HISTORIC_TAG } from "lexical";

/** In-memory snapshots keep document annotations and external section metadata together. */
export function createDocumentHistory(editor, initialSections = [], onAvailability = () => {}) {
  let sections = structuredClone(initialSections);
  let entries = [
    { state: editor.getEditorState(), sections: structuredClone(sections) },
  ];
  let position = 0;
  function notify() {
    onAvailability({ canUndo: position > 0, canRedo: position < entries.length - 1 });
  }
  function record(nextSections = sections) {
    sections = structuredClone(nextSections);
    entries = entries.slice(0, position + 1);
    entries.push({
      state: editor.getEditorState(),
      sections: structuredClone(sections),
    });
    position = entries.length - 1;
    notify();
    return structuredClone(sections);
  }
  function restore(index) {
    if (index < 0 || index >= entries.length) return null;
    position = index;
    editor.setEditorState(entries[position].state, { tag: HISTORIC_TAG });
    notify();
    sections = structuredClone(entries[position].sections);
    return structuredClone(sections);
  }
  notify();
  return {
    record,
    undo: () => restore(position - 1),
    redo: () => restore(position + 1),
    sections: () => structuredClone(sections),
  };
}
