# Local image editor

The authenticated `/studio/image/new` workspace is local-only. The selected file and its object URL remain in memory; replacement and unmount revoke the URL. Its decoded dimensions are provisional. Django's oriented canonical dimensions must be reconciled before future server-side region creation; never submit local coordinates against different dimensions without explicit remapping and validation.

Regions have a local-only identifier, an `image_region` selection with integer pixel coordinates, and a nullable integer `price_minor`. Pointer gestures are committed once to local undo history; the inspector offers keyboard-accessible numeric editing. Zoom and pan affect presentation only.

The local preview first creates a separate PNG raster and replaces each protected rectangle with an opaque constant before rendering. A synthetic gradient overlay provides the soft-focus appearance without sampling source pixels. The preview component receives only the new masked URL. This creator-side simulation is not an access-control boundary and must never be exposed as a public preview. Future public previews must use the backend's masked PNG. This phase performs no image upload, draft persistence, publication, AI analysis, payment or entitlement requests. The publish button remains disabled.

Prices use provisional INR limits of 100–100000 paise in `config/imageEditor.config.js`; future integration must use the backend's active configuration. Region actions and undo/redo are checked against image dimensions, overlap, pricing and lifecycle capabilities. Local IDs are stripped by `adapters/imageSection.js` when preparing a future API payload.

Backend decoding, animation detection, MIME verification and canonical orientation remain authoritative. Browser decoding and MIME checks are convenience checks only. The prior implementation status document and image API files were absent from this checkout; no existing API services were modified.

Run non-browser tests with `node --experimental-default-type=module --test features/image/tests/editor.test.js`. Pointer, touch, resizing, viewport and visual behavior need manual browser verification.
