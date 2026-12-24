# Image editor phase 1: contract alignment

## Audit and contract

The existing editor already used local IDs, `image_region` selections and integer pixel coordinates, with pointer mapping based on the displayed image bounds. Its preview rendered the local original under CSS masks, its pricing had no provisional bounds, and its history reducer did not validate restored snapshots. The OpenAPI `ImageSelection`, `SectionWrite`, `OwnerSection`, `Recommendation` and `Analysis` schemas confirm the `image_region` discriminator, `rect`, nullable draft `price_minor`, and server-owned identifiers. Drafts permit geometry changes; the first publication freezes geometry and metadata even after unpublishing.

## Changes and preserved behavior

The editor retains upload, selection, move and resize, numeric inspection, pricing, zoom, pan, history and the unavailable AI interface. Region state now validates bounds, overlap, IDs and prices before committing or restoring history. Capability rules reject frozen geometry and disallow clearing a published price. The section adapter removes local-only IDs and validates advisory recommendations against the originating revision and existing selections. Accepted AI is not enabled in this phase.

`imageEditor.config.js` provides provisional INR bounds of 100–100000 paise. Inputs are parsed from decimal strings without floating-point monetary arithmetic; null represents an unpriced draft. The combined amount is informational and is not a whole-image purchase price. The contract treats these limits as provisional: Phase 2 must use active backend configuration rather than assuming these are deployed bounds.

## Coordinates and preview security

Pointer mapping uses the actual displayed image rectangle, with floor on minimum edges and ceiling on maximum edges. Stored coordinates are integer pixels in provisional local decoded dimensions. The backend's oriented canonical dimensions are authoritative; future upload integration must explicitly reconcile dimensions before persisting geometry. Touching edges are allowed; intersections and out-of-bounds coordinates are rejected. Invalid gestures retain committed geometry.

The creator-only preview draws the local source to an off-screen canvas, replaces every protected rectangle with a constant opaque theme color, encodes a separate PNG, and passes only that masked URL to the preview renderer. A static opaque gradient adds a soft-focus appearance independent of protected pixels. Object URLs are revoked on replacement, closing preview and unmount. This local simulation is not an access-control boundary: production consumers must receive only server-masked PNGs and separately authorized crops. No client-side overlay protects pixels already delivered to a consumer.

## Validation and follow-up

The non-browser suite covers geometry, pricing, lifecycle, history, payload adapters and a fixture-backed masking context. The fixture demonstrates that the masking calls replace protected test pixels independently of their prior values; it does not execute a real browser canvas or prove backend pixel security. Lint, production build and the combined non-browser test suite were run after this change. Browser rendering, touch interaction, canvas encoding and backend pixel/security checks remain unverified by request.

Phase 2 still needs actual upload and canonical dimension handling, server-confirmed drafts and revisions, section CRUD, server-generated safe previews, publication lifecycle integration, and the separately gated AI and payment integrations. No backend calls or fake publication were added here.
