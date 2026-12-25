# Image editor: Phase 2 integration status

## Contract and scope

The available detailed contract and OpenAPI identify themselves as **1.2.0-proposed**. No newer approved contract was found in this checkout. The image feature specification, v1 contract, endpoint reference, OpenAPI, mock fixtures, deployment notes and Phase 1 completion notes were inspected. The deployment report says configuration is not yet operational: the editor does not probe it or claim provisional limits are server configuration. Backend price validation remains authoritative. Verify the actual deployment before release.

The creator can upload a multipart image with a stable idempotency key, open the server-assigned draft, retrieve the owner-only canonical PNG, create and update sections, edit prices and metadata, delete sections and reopen drafts from Studio. This is an integration implementation, not a verified live backend workflow. Local pre-upload regions are explicitly discarded only after confirmation, since canonical orientation and dimensions may differ. There is no original-image fallback on retrieval failure.

## Data and safety

The existing central client handles credentialed same-origin requests, CSRF, multipart, binary PNG validation, cancellation, structured errors and no-store. Image mutations carry the auth context and the latest confirmed parent revision. Editing is single-flight: the UI blocks other mutations while a request is pending and reloads the authoritative owner document after each successful write. On failure, including ambiguous outcomes and revision conflicts, it stops editing and asks the creator to reload; it never blindly retries a section write. Reload requires confirmation because unconfirmed input may need to be reapplied. This is conservative recovery, not automatic merging or a queued multi-operation transaction.

An uncertain upload can be retried with its original in-memory key and exact inputs while the screen stays open. Leaving the screen loses that key; the creator should inspect Studio before creating a new draft. The original is fetched as an in-memory Blob, never through the image optimizer or persistent browser storage, and object URLs are revoked on cleanup. Session and identity changes invalidate private media; this requires live and manual verification. Canonical dimensions and response revision are checked before displaying the image. Region geometry uses the existing integer-pixel validation and coordinate utilities. The local masked preview remains a creator-only simulation, not a public security boundary.

Published and unpublished content uses the server-confirmed first-publication freeze; only price edits remain available. Server-backed undo/redo is disabled because safe inverse operations and conflict reconciliation are not implemented; local pre-upload undo/redo remains available. Configuration-driven limits, robust durable ambiguous-upload recovery across navigation, automatic conflict merging and server-backed undo/redo remain Phase 2 gaps. AI execution, secure server preview, publication and payments are deliberately deferred.

## Validation

- `node --experimental-default-type=module --test features/image/tests/*.test.js features/auth/tests/*.test.js features/library/tests/*.test.js features/blog-editor/tests/*.test.js`: 47 passed, including four isolated image service tests.
- `npm run lint`: passed.
- `npm run build`: passed, Next.js 16.5.3. PowerShell emitted an npm shim permission warning, but both commands completed successfully.
- No browser, authorized staging backend or production mutations were used. Fixtures do not verify deployed authorization, pixel security, cookies, orientation or complete user interactions.

## Phase 3 prerequisites

Verify contract approval, proxy/session behavior and core workflows against an authorized staging deployment. Complete the outstanding Phase 2 recovery and server history gaps and confirm `/config/` availability before using server price limits or enabling provider-gated AI. Continue to use the approved region service and canonical revision for any future recommendation acceptance.

Phase 3 integration work is recorded separately in [PHASE_3_COMPLETION.md](PHASE_3_COMPLETION.md). AI execution remains disabled; the Phase 2 recovery and server-history limitations remain open.

Phase 4 lifecycle and preview work is recorded in [PHASE_4_COMPLETION.md](PHASE_4_COMPLETION.md); its lifecycle-specific reconciliation does not resolve all Phase 2 recovery gaps.

Subsequent frontend history, conflict and upload-recovery work is described in [PHASE_4_1_COMPLETION.md](PHASE_4_1_COMPLETION.md). Earlier limitations above record the state at Phase 2 completion, not the current implementation.
