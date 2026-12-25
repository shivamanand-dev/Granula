# My Library

The page loads the authenticated owner's published content and purchased section entitlements from the existing Django APIs. It never substitutes sample posts when a request fails. Image cards may load only a revision-pinned owner-safe preview, on demand; missing previews use a neutral placeholder. Private media is kept in memory and object URLs are revoked.

Neither list API specifies search or arbitrary ordering. The client reads the documented pages (up to 100 records per request), then filters and sorts the complete view and displays it incrementally. This trades initial load time and memory for accurate search, sorting and totals; very large collections would benefit from backend-supported search and sorting. Reopening the page or returning focus revalidates the collection.

Purchase entries represent individually purchased sections. Reader and crop routes are not implemented in this frontend, so access actions remain disabled. No owner-original image, private crop, or fabricated whole-post purchase is used.
