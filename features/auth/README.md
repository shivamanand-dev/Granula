# Authentication integration

The `/login` and `/signup` forms currently validate locally and call the boundary in `features/auth/services/authService.js`. The boundary does not receive credentials or make a request; it reports that authentication is not connected. No account is created and no session is established.

Connect the boundary only after the backend contract defines the endpoints, payloads, error responses, session handling, and successful redirect. Pass credentials directly to the agreed transport at that time; do not persist or log passwords. The signup form currently uses a provisional eight-character minimum, which must be reconciled with the backend password policy before integration. No password recovery, social login, or terms acceptance flow exists in this repository.
