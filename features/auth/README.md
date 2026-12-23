# Authentication integration

The browser uses the same-origin `/api/v1` rewrite. Set `API_BACKEND_URL` to the Django API base and `NEXT_PUBLIC_API_BASE_URL` to `/api/v1`; see `.env.example`. The Next.js rewrite appends Django's required trailing slash. A deployment proxy must preserve cookies, Origin and Set-Cookie, use HTTPS, and be verified in its actual hosting environment.

`lib/api` contains the transport, structured errors, CSRF initialization and authentication operations. The CSRF token and nonsecret auth context are kept only in memory. The AuthProvider restores `/auth/me/`, distinguishes 401 from network errors, and synchronizes identity changes across tabs. Authentication mutations are never automatically retried. A lost login or registration response is reconciled via `/auth/me/`.

The Explore server action checks Django's `/auth/me/` using the incoming session cookie before returning the authenticated sample feed. This check fails closed if Django is unavailable. The browser provider independently reports a network failure rather than treating it as a confirmed logout.

The backend enforces Django password validators beyond the documented minimum of eight characters; errors from those validators are displayed. No password, session identifier, or CSRF token is stored in browser storage. Production session security and logout invalidation depend on Django and the deployment proxy.
