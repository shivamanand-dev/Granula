# Blog editor implementation checklist

- [ ] Phase 1: Lexical workspace, route, serialization, basic formatting and history.
- [ ] Phase 2: transactional MarkNode selections, metadata consistency and required headless tests.
- [ ] Phase 3: advanced formatting, blocks, images and accessible insertion.
- [ ] Phase 4: IndexedDB drafts, assets, recovery and immutable local publishing.
- [ ] Phase 5: creator and redacted simulated reader preview.
- [ ] Phase 6: deterministic, revision-checked mock recommendations.
- [ ] Phase 7: responsive design, accessibility and source-level inspection.
- [ ] Phase 8: non-browser regression tests, lint, build and traceability documentation.

Do not proceed beyond Phase 2 before the required document-model acceptance tests pass. Browser and visual verification are explicitly excluded.

## Current state

This is an incomplete foundation, not a production-ready editor. The public
`/create/blog` route currently provides a Lexical writing surface, basic inline
formatting, a monetization dialog and an in-memory sidebar. Section boundaries
are stored in Lexical MarkNodes; section metadata and document snapshots are
kept together in an in-memory history. Headless tests exercise representative
cross-paragraph, formatting, overlap, serialization and editing operations.

There is no draft persistence. Refreshing or closing the page loses the draft;
the editor displays an unsaved status and attempts to warn before navigation.
Undo/redo integration, selection boundaries, copy/paste, reconciliation and
accessibility require further verification before this foundation can be
considered reliable. Cover images, advanced formatting, IndexedDB recovery,
reader previews, local publishing and mock recommendations are not implemented.
The required phase 2 acceptance criteria and subsequent phases remain open.

Run the current non-browser tests with:

```sh
node --experimental-default-type=module --test features/blog-editor/tests/core.test.js
```
