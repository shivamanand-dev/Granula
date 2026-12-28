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

## Phase 5.2: deferred IME work

Ordinary keyboard insertion at premium section boundaries is implemented.
Advanced IME composition reconciliation and a composition-related save guard
are not implemented and are deferred to Phase 5.2F. IME input has not been
verified as safe. Phase 5.2D.1d must account for all shared save-coordinator
entry points when coordinating this future guard with document and section
mutations. Manual multilingual and mobile keyboard testing remains pending.

## Phase 5.2D: reduced MVP scope closed

The deployed save failure has not been reproduced; its precise cause remains
unknown. The confirmation path previously compared JSON property and section
order, which can reject a valid response after a successful PATCH. The editor
now compares contract fields and validates ranges, prices and advancing revision.
Known 400 and authorization failures receive more specific messages. Files changed
for this fix: components/BlogEditor.js, utils/saveConfirmation.js and
/tests/apiIntegration.test.js. The full non-browser suite passed 128 tests;
lint, production build and git diff --check passed. npm printed a PowerShell
access warning while invoking lint and build, but both commands succeeded.

The project owner officially closed Phase 5.2D under the reduced MVP scope.
The create, edit, save, section management and restore flows exist. In particular, removing monetization when an
invalid pending edit prevents saving remains unresolved. IME membership can
bypass intent verification; composition safety is not implemented. Manual
browser testing must cover creation, formatting, saving, selection, pricing,
section management, reopen, concurrent edits, stale revisions and mobile IME.
A sanitized failing request ID, status, response body and revision/context
headers are needed to diagnose the deployed failure without exposing article
text or credentials. Backend behavior and manual verification remain pending.

Deferred: comprehensive deletion and replacement remapping (5.2D.1c), advanced
autosave, structural remapping (5.2D.2), clipboard membership reconstruction
(5.2D.3), server-aware section history (5.2D.4), multi-session conflict
merging (5.2D.5), and full IME reconciliation (5.2F). AI and payments remain
paused; Phase 6 remains paused.

## Phase 5.2D: document redo regression

The editor uses a custom snapshot history, not Lexical HistoryPlugin. Its
critical-priority command handlers serve both the toolbar and Lexical's keyboard
shortcuts; there were no CAN_UNDO/CAN_REDO subscriptions. After undo, a restored
editor state could reach the update listener after the temporary restoration
flag was cleared. Recording that state as a new edit truncated the redo branch.
Autosave confirmation updates server metadata and does not reconstruct marks;
confirmed section mutations intentionally rebase snapshot history because
server-backed section history remains deferred.

History restores now use Lexical 0.54's HISTORIC_TAG, which the update listener
ignores when recording changes. Toolbar availability follows the actual history
position. Existing publication and pending-mutation command guards and dirty
tracking on successful restores remain in place. The feature suite includes
headless command, multiple-step, save-confirmation, premium-mark, availability,
selection-only and guard coverage. These tests simulate command routing and save
confirmation; they do not mount the React editor or exercise actual keyboard
DOM events, asynchronous network scheduling, or a live server.

Manual checks remain: toolbar and Ctrl+Y/Ctrl+Shift+Z in supported browsers,
undo/redo while autosaves are in flight, premium ranges and prices after saving
and reopening, and publication/mutation restrictions. No browser testing or
live backend mutations were performed. Advanced server-backed history for
section mutations remains deferred.

Automated verification: 131 feature tests passed (including the 128-test
baseline), lint and production build passed, and git diff --check passed.

## Phase 5.2D: owner manual MVP verification

The project owner reported the following manual results:

| Test | Scenario | Result |
| --- | --- | --- |
| T01 | Create a blog, write text, and verify autosave | Pass |
| T02 | Edit an existing blog and verify the save confirmation error no longer appears | Pass |
| T03 | Create a premium section and assign a price | Pass |
| T04 | Edit an existing premium section's price or selection | Pass |
| T05 | Remove monetization while preserving the original text | Pass |
| T06 | Use Undo and Redo through the toolbar | Pass |
| T07 | Use Ctrl+Z, Ctrl+Y, and Ctrl+Shift+Z | Pass |
| T08 | Verify Undo and Redo after autosave completes | Pass |
| T09 | Refresh and verify saved text, premium highlights, and prices | Pass |
| T10 | Verify unsupported premium edits can be safely undone | Pass |

These results are owner-reported. They do not establish coverage of the other
previously documented deferred scenarios, including IME and server-backed
section history.


## Phase 5.2E: integration status (in progress)

| Item | Status |
| --- | --- |
| E-01 Contract and existing implementation review | Partial; further end-to-end verification needed |
| E-02 Owner safe preview | Server projection supports locked sections; further integration verification needed |
| E-03 Locked passage design | Basic existing presentation; shared polished component outstanding |
| E-04 Publication validation | Current preview and section prices checked; complete checklist outstanding |
| E-05 Publish and unpublish | Existing revision-aware requests; uncertain result requires reopen |
| E-06 Republish | Existing lifecycle controls; recovery verification outstanding |
| E-07 First-publication freeze | Existing editor guards; full entry-point audit outstanding |
| E-08 Explore | Existing server-backed feed and public links |
| E-09 Public blog reader | Existing safe fragment renderer; full integration audit outstanding |
| E-10 Section access | Existing independent access and protected-content services |
| E-11 Session isolation | Existing keyed reader and abort handling; further tests needed |
| E-12 Payments | Purchase execution remains disabled |
| E-13 Library | Existing entitlement recovery; full verification outstanding |
| E-14 Automated verification | Existing fixture coverage; requested integration coverage incomplete |
| E-15 Manual and backend verification | Not performed; owner verification pending |

Changes: components/BlogEditor.js, components/BlogPreview.js,
services/blog.service.js and tests/apiIntegration.test.js. Reuses the existing
reader, section access, library and lifecycle services. Owner preview uses
GET /studio/contents/{id}/preview/ and rejects stale revisions and malformed
locked fragments. Public content and purchased sections use existing public
detail and section access/content endpoints. The backend remains responsible
for authorization and secure projection; no live backend behavior was verified.

Remaining release limitations include unresolved premium membership and IME
safety, incomplete lifecycle uncertainty recovery, and incomplete security
and integration testing. Owner manual checks should cover the complete creator
and reader workflows, stale revisions, multiple independently locked passages,
session changes, and purchased content after unpublishing. Advanced editor
features are post-MVP, not implemented; Phase 6 remains paused.

## Phase 5.2E.1: lifecycle recovery work in progress

The lifecycle handler now refuses submission during an active save or mutation,
checks the returned lifecycle state, and refetches owner state after an
uncertain outcome without retrying the write. It requires reopening before
continuing and keeps editing disabled while synchronization is blocked. The
existing secure preview, revision and price checks remain in place.

This milestone is not complete: the dedicated publication checklist and dialog,
in-place revision reconciliation, and requested lifecycle integration tests
remain outstanding. IME and premium membership correctness remain unresolved;
range validity alone does not establish membership intent. Manual verification
must cover publish, unpublish, republish, stale revisions and uncertain network
outcomes. No browser or live backend verification was performed. The existing
132 non-browser tests and production build passed; lint and diff checks passed.

## Phase 5.2E.1: reduced publication workflow

The blog editor now presents a confirmation dialog with a readiness checklist
for title, confirmed document and ranges, section prices, current secure
preview, pending work and known sync conflicts. Confirmation rechecks those
conditions and uses the existing lifecycle service. Unpublish also asks for
confirmation. First-publication freeze is explained in the dialog. Successful
lifecycle changes reload the owner page; uncertain results refetch owner state
and require reopening without replaying the mutation. Advanced in-place
reconciliation remains deferred.

Files added: components/BlogLifecycleDialog.js, utils/publicationChecklist.js,
and tests/publicationChecklist.test.js; components/BlogEditor.js was updated.
The feature suite passed 134 tests; lint, production build and git diff --check
passed. New tests cover readiness, free-only blogs, unpriced sections and stale
previews. They do not mount the dialog or fully exercise lifecycle recovery,
duplicate submissions or backend refresh behavior; those require further
integration and owner manual verification. No browser or live backend tests were
performed. IME and premium membership intent remain unresolved; valid ranges
alone do not establish correct membership. This is not a claim of readiness for
unrestricted production publication. AI, payments and Phase 6 remain paused.

## Phase 5.2E.1: owner manual verification

The project owner reported the following results:

| Test | Scenario | Result |
| --- | --- | --- |
| 1 | Preview a blog containing multiple premium sections | Pass |
| 2 | Verify premium passages are locked in preview | Pass |
| 3 | Attempt to publish with an unpriced section | Pass |
| 4 | Assign valid prices and publish the article | Pass |
| 5 | Open the article using View Publication | Pass |
| 6 | Verify the published blog appears on Explore | Pass |
| 7 | Unpublish the article and verify public access is restricted | Pass |
| 8 | Republish the article | Pass |
| 9 | Verify body editing is restricted after first publication | Pass |
| 10 | Verify existing premium section prices can still be updated | Pass |

These results are owner-reported and do not resolve the previously documented
IME and premium membership safety limitations or establish complete backend
security verification. Advanced in-place lifecycle reconciliation remains deferred.

## Phase 5.2E.1: official closure

The project owner officially closed Phase 5.2E.1 under MVP scope after the ten
owner-reported manual passes above and the previously reported 134 automated
tests. This decision does not resolve the documented IME and premium
membership safety limitations.

## Phase 5.2E.2: public blog reading

Explore uses the published content list and links to the existing public reader.
The reader renders free runs and locked section tokens from the server projection,
shows independent prices and checks each section through the documented access
and content endpoints. Clicking a previously checked locked passage now opens
purchase details; payment execution remains disabled. The reader remounts for
session and content changes, aborts pending requests, and keeps authorized text
in memory only. My Library retains the existing purchased-section route, which
checks entitlement and retrieves that section directly even when the public
article is unavailable. The shared API client requests no-store responses.

The reader and Explore now copy only documented public fields into UI state;
unexpected private fields in responses are discarded. This is a defense in
depth and cannot prevent a backend from sending sensitive bytes over the
network or placing them in public descriptions: backend projection and
access authorization remain essential and were not verified against a live
service. Modified files: reader/services/content.service.js,
reader/components/ContentReader.js, reader/tests/reader.test.js,
explore/services/explore.service.js and explore/tests/explore.test.js.
Fixture-based tests include public field isolation and existing access, identity,
context and payment-gate coverage. Manual verification remains necessary for
multiple sections and independent access, login/logout/account switching,
purchased-section recovery after unpublishing, Explore refresh, and network,
HTML and cache inspection on an authorized test backend. No browser testing or
live backend mutation was performed. Phase 5.2D stays closed; IME and premium
membership limitations remain, and AI, payments and Phase 6 remain paused.

Automated verification: 136 feature tests passed, including the 134-test baseline; lint, production build and git diff --check passed.

## Phase 5.2E.2: owner manual testing report

The owner reported 18 passed, 0 failed, 0 blocked, and 2 not run:

| Test | Scenario | Result |
| --- | --- | --- |
| A01 | Published blog appears on Explore | Pass |
| A02 | Blog link opens the correct reader | Pass |
| A03 | Title, creator and free content display correctly | Pass |
| A04 | Article formatting is preserved | Pass |
| A05 | Multiple premium passages appear independently locked | Pass |
| B01 | Each premium passage displays its correct price | Pass |
| B02 | Guest interaction prompts authentication | Pass |
| B03 | A logged-in user without access cannot read premium text | Pass |
| B04 | Previously checked locked passage opens purchase details | Pass |
| B05 | Payment execution remains disabled | Pass |
| B06 | Interacting with one passage does not unlock another | Pass |
| C01 | Creator can retrieve authorized premium passages | Pass |
| C02 | Existing purchased passage opens, if a test entitlement exists | Not run |
| C03 | Purchased passage remains accessible after unpublishing | Not run |
| C04 | Logout clears previously retrieved protected text | Pass |
| C05 | Account switching does not expose another user's protected content | Pass |
| D01 | Unpublished blog cannot be opened publicly | Pass |
| D02 | Republished blog becomes accessible again | Pass |
| D03 | Reader layout works on mobile | Pass |
| D04 | Existing image reader functionality remains unaffected | Pass |

No observations were supplied. Purchased-entitlement recovery, including after
unpublication, remains unverified manually. These owner-reported UI results do
not establish complete backend authorization, response or cache security.

## Phase 5.2E.3: owner closure

Phase 5.2E.3 is closed by the owner's decision. The existing preview and reader
use separate locked-passage presentations with server-projected tokens and
prices. A shared locked-passage component and additional E.3-specific security
verification were not implemented or independently verified; closure is not
proof of those originally proposed deliverables.

## Phase 5.2F: stabilization audit

| Workflow | Existing status and evidence | Remaining verification |
| --- | --- | --- |
| Create, save, autosave | Server draft and revision-aware save; owner 5.2D tests passed | Interrupted saves, concurrent edits and unsupported membership cases |
| Formatting and undo/redo | Existing Lexical controls; owner 5.2D tests passed | IME and broader keyboard/device coverage |
| Premium sections and pricing | Section management and server remapping exist; owner tests passed | Membership intent, replacement, clipboard and IME are not safely contained |
| Preview and publication | Safe server preview, price checks, lifecycle and freeze guards; owner 5.2E.1 tests passed | Uncertain outcomes require reopen; no live backend security audit |
| Explore and public reader | Server feed, safe fragments, individual access; owner 5.2E.2 tests passed | Backend projection and cache security verification |
| Library recovery | Authorized section route implemented | Purchased entitlement and post-unpublish recovery not manually tested |
| Creator dashboard | Existing blog type filter and performance endpoints | Owner verification with real blog performance data |
| Image regression | Existing image feature tests remain in suite | No new visual or live backend testing |
| Responsive/accessibility | Existing responsive styles and controls; owner reported mobile reader pass | Full keyboard, screen reader and responsive audit |

This audit fixed public blog response validation to reject duplicate block IDs
and repeated locked section tokens within one block, and reject duplicate
protected-text parts for a block. These invalid responses could previously
produce ambiguous content placement. It also corrected a stray character in
the owner preview's locked-section label. The new headless regression test
covers duplicate public blocks and tokens; protected-part validation is not
covered by a new integration test.

Release blockers: IME composition bypasses the ordinary premium-boundary guard,
and unsupported membership changes can appear geometrically valid while
reflecting incorrect creator intent. Neither is safely contained by existing
validation; do not treat this audit as approval for unrestricted publication.
Backend authorization and safe projection require authorized end-to-end
verification. Purchased access after unpublishing awaits a test entitlement.
Advanced section history, structural/clipboard remapping, IME reconciliation,
and in-place lifecycle conflict merging remain deferred. AI, payments and Phase
6 remain paused.

Owner final manual checklist: create and reopen a draft; exercise autosave,
formatting and undo/redo; create, price, change and remove sections; preview,
publish, unpublish and republish; check Explore and dashboard blog performance;
check guest, owner and separate-account access and logout; verify purchased
passages before and after unpublishing when an authorized entitlement exists;
inspect responsive layout, keyboard and screen-reader operation; verify IME and
premium-boundary behavior only after a safe mitigation is available. No browser
automation or live backend mutations were performed in this audit.

Automated verification: 137 feature tests passed (136 baseline preserved), lint,
production build and git diff --check passed. The non-browser tests do not prove
deployed backend authorization or visual accessibility.

## Phase 5.2: owner closure

The project owner closed Phase 5.2 under the agreed MVP scope. The IME and
premium membership risks documented above remain unresolved and must not be
interpreted as verified or safely contained by this closure.
