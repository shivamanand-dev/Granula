# Explore integration

Explore continues to use its local sample dataset. Guest preview limits are enforced before sample data reaches the client. Additional sample posts are returned by a server action only after `getSession` confirms the incoming session with Django. Session lookup uses a no-store request and fails closed if the backend is unavailable. This is separate from the browser authentication provider and does not replace backend authorization for future real content endpoints.
