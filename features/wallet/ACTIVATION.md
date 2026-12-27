# Owner guide: controlled AI activation

**Do not activate yet.** The connected editor flows and billing still need the
manual and backend checks below. The frontend gate is a deployment safeguard,
not an authorization boundary; the backend remains responsible for access and
billing enforcement. Use a restricted, authorized test deployment and test
accounts. Payments and wallet recharge remain deferred.

## Deployment settings

The following public build-time variables must all equal `true` for the UI and
shared service to allow generation. They are attestations, not credentials:

- `NEXT_PUBLIC_AI_EXECUTION_ENABLED=true` — deliberately enable the feature.
- `NEXT_PUBLIC_AI_BACKEND_CONFIRMED=true` — the owner has independently verified
  the target backend and worker support the documented AI and wallet APIs.
- `NEXT_PUBLIC_AI_OWNER_AUTHORIZED=true` — the owner authorizes chargeable testing.
- `NEXT_PUBLIC_AI_COORDINATION_CONFIRMED=true` — cross-tab coordination and
  recovery have been verified for the target environment.

Do not set these merely to make the button appear. They apply to all eligible
users of the deployment, not to one test account. Verify access restrictions,
backend readiness, wallet configuration and Web Locks support first. The client
also requires valid INR limits from `/config` and a browser with Web Locks.
These `NEXT_PUBLIC_` values are embedded during the Next.js build: rebuild and
redeploy (or restart the development server) after changing them.

## Header and recovery check

In an authorized test account, use the application and browser network tools to
inspect a historical `GET /api/v1/wallet/usage` request for an existing test
intent. Verify the same-origin request carries the original `X-Usage-Key` and
current `X-Auth-Context`, the proxy forwards both, and the returned key and
`content-id:revision` source match the original intent. Do not record credentials
or article text. A 404 or pending/review status is unresolved; do not retry the
POST or clear the record. Confirm settled usage shows the backend's final charge.

## Controlled workflow

1. On an isolated funded test account, save a draft image, open AI Blur, review
   the displayed maximum reservation and privacy disclosure, and explicitly
   consent to one analysis. Inspect suggested regions and accept compatible
   regions sequentially, checking server IDs and revisions.
2. Repeat once with a saved blog. Check formatting and UTF-16 passage boundaries,
   review and accept compatible suggestions, and verify a suggestion below the
   existing three-word minimum is not silently expanded.
3. Compare available and reserved GC, usage status, final `charge_gc` and ledger
   entries against backend responses. The server calculates charges; settlement
   alone does not establish that recommendations were generated. Test refresh,
   session switching, unresolved outcomes and cross-tab duplicate prevention
   using only authorized test data. Do not submit another analysis to probe status.
4. Verify manual monetization, preview and publication still work. IME and premium
   membership intent risks remain unresolved release blockers; this procedure
   does not establish unrestricted production readiness.

## Disable

Remove or set any one of the four attestations to a value other than `true`,
then rebuild/redeploy or restart the development server. Preserve unresolved
intent records and use historical usage lookup or support for reconciliation;
do not infer cancellation or a refund from disabling the UI.
