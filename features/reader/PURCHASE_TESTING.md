# Individual section purchase: controlled Test-mode verification

Use an explicitly authorized Test environment and test accounts. Confirm the
backend reports `payment_ready: true`, `payment_mode: test` and the correct
`rzp_test_` public key. Confirm authenticated CSRF, context and idempotency
headers reach the backend. Never use Live credentials or real-card data.

1. Open a published blog with at least two locked sections as a different
   authenticated reader. Check access, review the price, and complete an
   authorized Test payment for one passage. Confirm the backend transaction and
   entitlement, then verify only that passage is revealed and appears in Library.
2. Repeat for one region in an image containing multiple locked regions. Confirm
   only the authorized crop appears and the public image remains masked elsewhere.
3. Exercise changed prices, existing entitlements, checkout dismissal and
   explicitly resuming the same pending order, duplicate clicks, navigation,
   session switching, verification delay, failure and review. Reconcile each
   outcome against backend transaction and access records; do not infer success
   from checkout alone.
4. Confirm existing purchased sections remain recoverable in Library when the
   content is unpublished, where supported. Verify logout clears protected text
   and crop state and that another account cannot see it.

An interrupted checkout without a confirmed dismissal remains protected; refresh
transaction status or contact support. Pending and review results do not grant
access. The implementation agent did not run browser testing or a checkout; the
above are owner checks, not completed results. Live payments remain disabled.
