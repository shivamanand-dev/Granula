import test from 'node:test';
import assert from 'node:assert/strict';
import { createHeadlessEditor } from '@lexical/headless';
import { $createParagraphNode, $createTextNode, $getRoot, HISTORIC_TAG, REDO_COMMAND, UNDO_COMMAND, COMMAND_PRIORITY_CRITICAL } from 'lexical';
import { MarkNode } from '@lexical/mark';
import { createDocumentHistory } from '../utils/history.js';
import { $monetizeSelection, $indexMonetization } from '../utils/annotations.js';
import { confirmBlogSave } from '../utils/saveConfirmation.js';

function setup() {
  const editor = createHeadlessEditor({ namespace: 'history-integration', nodes: [MarkNode], onError: e => { throw e; } });
  editor.update(() => $getRoot().append($createParagraphNode().append($createTextNode('base'))), { discrete: true });
  let availability, frozen = false, pending = false, dirty = 0;
  const history = createDocumentHistory(editor, [{ id: 'paid', price_minor: 500 }], value => { availability = value; });
  editor.registerUpdateListener(({ dirtyElements, dirtyLeaves, tags }) => {
    if (tags.has(HISTORIC_TAG) || (!dirtyElements.size && !dirtyLeaves.size)) return;
    dirty++;
    history.record();
  });
  for (const [command, direction] of [[UNDO_COMMAND, 'undo'], [REDO_COMMAND, 'redo']]) editor.registerCommand(command, () => {
    if (!frozen && !pending && history[direction]()) dirty++;
    return true;
  }, COMMAND_PRIORITY_CRITICAL);
  const edit = text => editor.update(() => $getRoot().getFirstChild().getFirstChild().setTextContent(text), { discrete: true });
  const text = () => editor.getEditorState().read(() => $getRoot().getTextContent());
  return { editor, edit, text, history, availability: () => availability, dirty: () => dirty, freeze: value => { frozen = value; }, pending: value => { pending = value; } };
}
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

test('commands restore typing and keep redo available across deferred commits and save confirmation', async () => {
  const h = setup();
  h.edit('first'); h.edit('second');
  h.editor.dispatchCommand(UNDO_COMMAND); await flush();
  assert.equal(h.text(), 'first'); assert.deepEqual(h.availability(), { canUndo: true, canRedo: true });
  const document = { blocks: [{ id: '00000000-0000-4000-8000-000000000001', kind: 'paragraph', runs: [{ text: h.text(), marks: [] }] }] };
  const body = { title: 'Title', description: '', category: null, document, text_section_ranges: [] };
  confirmBlogSave({ ...body, status: 'draft', revision: 2, sections: [] }, body, [], 1);
  assert.equal(h.availability().canRedo, true);
  h.editor.dispatchCommand(UNDO_COMMAND); await flush(); assert.equal(h.text(), 'base');
  h.editor.dispatchCommand(REDO_COMMAND); await flush(); assert.equal(h.text(), 'first');
  h.editor.dispatchCommand(REDO_COMMAND); await flush(); assert.equal(h.text(), 'second');
  assert.deepEqual(h.availability(), { canUndo: true, canRedo: false });
});

test('selection-only updates preserve redo; new edits clear it and guards block commands', async () => {
  const h = setup(); h.edit('first'); h.editor.dispatchCommand(UNDO_COMMAND); await flush();
  h.editor.update(() => $getRoot().getFirstChild().selectEnd(), { discrete: true });
  assert.equal(h.availability().canRedo, true);
  h.freeze(true); h.editor.dispatchCommand(REDO_COMMAND); await flush(); assert.equal(h.text(), 'base');
  h.freeze(false); h.pending(true); h.editor.dispatchCommand(REDO_COMMAND); await flush(); assert.equal(h.text(), 'base');
  h.pending(false); h.edit('new'); assert.equal(h.availability().canRedo, false);
  h.editor.dispatchCommand(REDO_COMMAND); await flush(); assert.equal(h.text(), 'new');
});

test('premium marks and price survive ordinary undo and redo', async () => {
  const editor = createHeadlessEditor({ namespace: 'premium-history', nodes: [MarkNode], onError: e => { throw e; } });
  editor.update(() => { const text = $createTextNode('one two three'); $getRoot().append($createParagraphNode().append(text)); text.select(0, 13); $monetizeSelection('paid'); }, { discrete: true });
  const history = createDocumentHistory(editor, [{ id: 'paid', price_minor: 500 }]);
  editor.registerUpdateListener(({ dirtyElements, dirtyLeaves, tags }) => { if (!tags.has(HISTORIC_TAG) && (dirtyElements.size || dirtyLeaves.size)) history.record(); });
  editor.update(() => $getRoot().getFirstChild().getAllTextNodes()[0].setTextContent('one two three four'), { discrete: true });
  assert.equal(history.undo()[0].price_minor, 500); await flush();
  editor.getEditorState().read(() => assert.deepEqual($indexMonetization().get('paid'), ['one two three']));
  assert.equal(history.redo()[0].price_minor, 500); await flush();
  editor.getEditorState().read(() => assert.deepEqual($indexMonetization().get('paid'), ['one two three four']));
});
