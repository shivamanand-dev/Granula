# Wallet recharge: controlled Test-mode verification

The recharge flow requires an authenticated test account, browser Web Locks,
`payment_ready: true`, `payment_mode: test`, a `rzp_test_` public key from
`/config`, and `recharge_enabled: true` from `/wallet/pricing`. Confirm backend
worker readiness and proxy forwarding of session, CSRF and Idempotency-Key
headers with the backend team. These are server settings; no provider secret
belongs in the frontend. Never use a Live key.

With explicit owner authorization, open Wallet, choose an amount and verify the
displayed live conversion rate and estimate. Continue to Razorpay Test checkout
and use only provider-approved test credentials. Confirm that the checkout amount
and key match the backend order, then check the backend-confirmed recharge status,
wallet balance, recharge history and ledger. The client callback alone is not
success. Verify cancellation, delayed settlement, session switching and reload
using a designated test account and reconcile with backend records.

If creation is uncertain, use the dialog's **Resume same request** action; it
reuses the saved key and amount. For a known recharge ID use **Refresh status**.
Pending, verification and review states must not be treated as credit. Contact
support for a review or an unresolved record. A checkout already opened is not
automatically reopened, including after dismissal or interruption: the saved
intent remains until the backend reports success or failure. This conservative
restriction can require support for an indefinitely pending checkout.

No browser testing, checkout, payment or live backend mutation was performed by
the implementation agent. Test-mode operation and settlement require owner
verification. Premium section purchases remain disabled and outside this scope.
