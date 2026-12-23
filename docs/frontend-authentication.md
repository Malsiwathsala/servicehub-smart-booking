# Frontend authentication

The Serviva frontend uses native Fetch, React Context and an in-memory session controller. The Spring Boot authentication API remains authoritative for identity, token validity and roles.

## API client

Import the configured `api` from `@/features/auth/authSession`. Methods `get`, `post`, `put`, `patch` and `delete` accept a relative endpoint and options such as `query`, `body`, `signal` and `auth: true`. The base URL defaults to `/api`; paths may include that prefix once. Requests reject absolute URLs, traversal and redirects. Cookies are included only for designated authentication endpoints; authenticated business requests use bearer tokens.

Errors expose a kind (HTTP, network, cancelled or protocol), HTTP status, backend code, validation fields and request ID when available. Display generic HTTP messages for server errors; do not log request bodies, tokens or cookies. Only authenticated GET requests outside the authentication API are eligible for a single replay after a 401. Mutations and 403 responses are never automatically replayed.

## Session lifecycle

`AuthProvider` publishes the current user, role, status and operations through `useAuth`. Status is initializing, unauthenticated, authenticated or error. Startup performs refresh and verifies the identity through GET /auth/me. A missing or revoked refresh session becomes a guest; temporary failures offer a retry. Login verifies the returned identity through /me. Registration creates an account without signing in. Login and registration forms arrive in Phase 5.6.

Access tokens remain in module memory; the browser manages the HttpOnly refresh cookie. Each cookie mutation fetches a fresh masked CSRF token and uses the backend's X-XSRF-TOKEN header. Concurrent refresh requests share one operation. Cookie mutations are queued in order, and Web Locks serialize them across same-origin tabs in supporting browsers. Generation checks discard stale responses after logout or newer login. Logout clears local state immediately and waits for server revocation, including any pending refresh. A failed logout is reported with an option to retry; a surviving cookie may restore a session after reload.

Web Locks coordinate only within a browser origin. Browsers without support fall back to per-tab serialization, so concurrent cross-tab refreshes can still trigger backend replay revocation. Distinct origins sharing a backend cookie also cannot coordinate through this lock. Tabs do not immediately synchronize UI identity; backend token validation rejects revoked sessions, and refresh will reject an unexpected account identity.

## Routing and Phase 5.6

Customer, provider and administrator route trees use RequireRole. The guard waits for restoration, redirects guests to /login with a validated internal return destination, and sends incorrect roles to /403. The public header and workspace header provide account actions. Route guards are presentation controls; backend authorization is required for each protected request.

Phase 5.6 should use the context login/register operations, display normalized validation errors, and validate the return destination again before navigating after login. Use the authenticated role to select the default dashboard.

## Development and production

Use the documented native PostgreSQL development setup and Vite /api proxy. For isolated verification, run the dev backend with DB_URL pointing to servicehub_test and the dedicated test database role. Never place credentials in VITE_ variables. Deploy with HTTPS, Secure cookies and explicit backend CORS origins. Prefer a same-origin API reverse proxy; if cross-origin, ensure the deployment's cookie attributes, CORS and browser policies support credentialed requests. Keep SPA history fallback separate from API routing.

From frontend, run npm ci, npm test and npm run build. Vitest and React Testing Library exercise mocked network responses and guard rendering; real browser/backend checks are separate.
