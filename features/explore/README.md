# Explore

Explore uses the credentialed same-origin API client to read the documented public content list. Type, topic and debounced search are sent to Django; pagination follows `next_page` and the guest gate appears only when `login_required_for_more` is returned. No sample feed is used.

Image cards accept only the exact public preview path for their content ID, retrieve the server-masked PNG without the Next.js optimizer, and revoke in-memory object URLs on cleanup. Blog covers and unavailable previews use neutral placeholders. No reader route is currently implemented, so cards do not prefetch content detail or claim to open a reader.

Feed requests are cancelled on filter, focus or authentication changes. Ordinary backend page-number pagination is not a snapshot: concurrent publication changes can shift items between requests despite ID deduplication. Backend masking and authorization still require independent live verification.
