# Sample library

`/library` uses the existing Django-backed server session check and remains unavailable to guests. The page and every library server action check the session independently. The collection and purchase records in `data/library.mock.js` are illustrative, shared sample data and are labelled as such in the UI; they are not actual user purchases or entitlements.

The service projects public Explore sample posts and groups successful mock records by post and unit. Repeated record IDs and repeated unit IDs are counted once; for repeated units the earliest successful record supplies the illustrative historical price. Totals use integer paise and are independent of search and filters. The service offers a cursor-based boundary for a future Django integration.

No reader-facing post detail routes exist yet, so the access actions are disabled. Future integration must obtain the signed-in user's purchases and authoritative section entitlements from Django, handle pagination and historical paid prices from the approved backend contract, and connect these actions only when reader routes exist. The creator preview does not feed this sample collection.

Run non-browser tests with `node --experimental-default-type=module --test features/library/tests/library.test.js`. Browser appearance and interactions require separate manual verification.
