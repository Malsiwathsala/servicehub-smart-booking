# Frontend authentication

The Serviva frontend uses native Fetch, React Context and an in-memory session controller. The Spring Boot authentication API remains authoritative for identity, token validity and roles.

## API client

Import the configured `api` from `@/features/auth/authSession`. Methods `get`, `post`, `put`, `patch` and `delete` accept a relative endpoint and options such as `query`, `body`, `signal` and `auth: true`. The base URL defaults to `/api`; paths may include that prefix once. Requests reject absolute URLs, traversal and redirects. Cookies are included only for designated authentication endpoints; authenticated business requests use bearer tokens.

Errors expose a kind (HTTP, network, cancelled or protocol), HTTP status, backend code, validation fields and request ID when available. Display generic HTTP messages for server errors; do not log request bodies, tokens or cookies. Only authenticated GET requests outside the authentication API are eligible for a single replay after a 401. Mutations and 403 responses are never automatically replayed. For appointment submission the shared client supports Idempotency-Key and expectedUserId; a changed authenticated account prevents dispatch.

## Session lifecycle

`AuthProvider` publishes the current user, role, status and operations through `useAuth`. Status is initializing, unauthenticated, authenticated or error. Startup performs refresh and verifies the identity through GET /auth/me. A missing or revoked refresh session becomes a guest; temporary failures offer a retry. Login verifies the returned identity through /me. Registration creates an account without signing in. The login and registration pages use these context operations.

Access tokens remain in module memory; the browser manages the HttpOnly refresh cookie. Each cookie mutation fetches a fresh masked CSRF token and uses the backend's X-XSRF-TOKEN header. Concurrent refresh requests share one operation. Cookie mutations are queued in order, and Web Locks serialize them across same-origin tabs in supporting browsers. Generation checks discard stale responses after logout or newer login. Logout clears local state immediately and waits for server revocation, including any pending refresh. A failed logout is reported with an option to retry; a surviving cookie may restore a session after reload.

Web Locks coordinate only within a browser origin. Browsers without support fall back to per-tab serialization, so concurrent cross-tab refreshes can still trigger backend replay revocation. Distinct origins sharing a backend cookie also cannot coordinate through this lock. Tabs do not immediately synchronize UI identity; backend token validation rejects revoked sessions, and refresh will reject an unexpected account identity.

## Routing and authentication pages

Customer, provider and administrator route trees use RequireRole. The guard waits for restoration, redirects guests to /login with a validated internal return destination, and sends incorrect roles to /403. The public header and workspace header provide account actions. Route guards are presentation controls; backend authorization is required for each protected request.

Phase 5.6 implements the login and registration routes through a shared AuthLayout, AuthForm and PasswordField. The responsive layout reuses the Serviva illustration and design system. The form validates on submission, associates field errors through FormField and RadioGroup, and focuses the first invalid control. Login uses email and password. Registration adds display name (up to 100 characters), role and password confirmation; confirmation remains frontend-only. Email addresses are limited to 254 characters. Registration passwords require at least 12 characters, and both login and registration enforce the backend limit of 72 UTF-8 bytes. Passwords are passed unchanged.

Public registration exposes CUSTOMER and PROVIDER only. The /register?role=PROVIDER landing-page contract preselects the provider option; all unsupported preferences default to CUSTOMER. Successful registration navigates to login with a success notice, because the server does not establish a session or verify email ownership. Providers still need to create a provider profile through future onboarding.

After login or session restoration, the verified role selects the corresponding workspace. A return destination is revalidated and must be within the user's own workspace. Public authentication pages wait for session initialization. The forms prevent simultaneous submissions, discard stale component updates, and never persist credentials. Normalized validation errors, duplicate email, generic invalid credentials, CSRF, network and server errors have accessible feedback. Rate limiting displays the backend's 15-minute guidance, or disables resubmission for Retry-After when the header is present. Failed submissions are never automatically retried.

Phase 5.10 uses the CUSTOMER guard for /customer/booking/review and /customer/booking/result/:bookingId. The review return destination is validated by the existing workspace rules. A booking POST returning 401 clears the in-memory authenticated state and requires explicit login and retry with the original customer and attempt key. See [appointment booking flow](appointment-booking-flow.md).

Password recovery, email verification and provider onboarding remain future work.

Phase 5.11 keeps the login and registration forms rendered with disabled controls during session initialization. A status message communicates initialization and the form retains its layout, reducing layout shift. The submit guard, role verification and authentication state machine remain authoritative. See [frontend quality and accessibility](frontend-quality-and-accessibility.md).

## Development and production

Use the documented native PostgreSQL development setup and Vite /api proxy. For isolated verification, run the dev backend with DB_URL pointing to servicehub_test and the dedicated test database role. Never place credentials in VITE_ variables. Deploy with HTTPS, Secure cookies and explicit backend CORS origins. Prefer a same-origin API reverse proxy; if cross-origin, ensure the deployment's cookie attributes, CORS and browser policies support credentialed requests. Keep SPA history fallback separate from API routing.

From frontend, run npm ci, npm test and npm run build. Vitest and React Testing Library exercise mocked network responses, guard rendering and form validation/navigation. Real browser checks use temporary accounts in servicehub_test (including an administrator provisioned through the documented operator procedure), with cleanup scoped to those accounts.
