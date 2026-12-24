# Authentication and authorization API

The database-backed dev and prod profiles provide the API under /api/auth. Swagger UI and /v3/api-docs expose the request and response schemas.

## Endpoints

| Method and path | Input | Successful response |
| --- | --- | --- |
| GET /api/auth/csrf | None | 200, CSRF header name and token, CSRF cookie |
| POST /api/auth/register | email, password, displayName, role | 201, user profile |
| POST /api/auth/login | email, password | 200, access token and user profile, refresh cookie |
| POST /api/auth/refresh | Refresh cookie | 200, new access token and rotated refresh cookie |
| POST /api/auth/logout | Refresh cookie if present | 204, session family revoked and cookie expired |
| GET /api/auth/me | Authorization: Bearer <access token> | 200, current user profile |

All authentication POST requests require the CSRF cookie and matching X-XSRF-TOKEN header obtained from the CSRF endpoint. JSON requests use Content-Type: application/json. The login, refresh and profile responses use Cache-Control: no-store.

Registration requires a valid email (up to 254 characters), a nonblank displayName (up to 100 characters), a password of at least 12 characters and at most 72 UTF-8 bytes, and a role of CUSTOMER or PROVIDER. Emails are normalized to lowercase and are unique. ADMIN is excluded from the request enum and from ordinary account creation.

The profile contains id, email, displayName, role and createdAt. Login and refresh return accessToken, tokenType (Bearer), expiresIn (900 seconds) and user (the same profile). The refresh token is delivered exclusively through Set-Cookie. Password hashes are excluded from DTOs.

## Browser integration

Use the Vite proxy in development and a same-origin HTTPS reverse proxy in production. The React client should keep access tokens in component or application memory, use credentials: include for cookie requests, and fetch a CSRF token before authentication POST requests. For example, a client can use this function with form-supplied values:

```javascript
async function authPost(path, body) {
  const csrfResponse = await fetch('/api/auth/csrf', {
    credentials: 'include',
    cache: 'no-store',
  })
  if (!csrfResponse.ok) throw new Error('Unable to obtain CSRF token')
  const csrf = await csrfResponse.json()
  return fetch('/api/auth/' + path, {
    method: 'POST',
    credentials: 'include',
    headers: {
      [csrf.headerName]: csrf.token,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
}
```

Call login with the email and password collected from the form. Store the returned accessToken in memory and send it with Authorization: Bearer <access token> when calling /api/auth/me or other protected resources. On reload use refresh to restore a session. Serialize refresh calls, including across browser tabs, to prevent legitimate parallel requests from being interpreted as replay. On refresh failure clear the in-memory access token and require login. On logout clear it and call the logout endpoint. Do not use localStorage or sessionStorage to persist access or refresh tokens.

The dev refresh cookie is servicehub_refresh, scoped to /api/auth, with HttpOnly and SameSite=Lax. The dev CSRF cookie is XSRF-TOKEN, HttpOnly and SameSite=Lax. The HTTPS prod profile uses __Host-servicehub_refresh and __Host-servicehub_csrf, with Secure, HttpOnly, SameSite=Lax, Path=/ and no Domain attribute. The __Host- prefix prevents a sibling subdomain from setting these cookies. Use a dedicated HTTPS origin and keep production secrets out of browser code. Explicit CORS origins allow credentials, and untrusted origins are rejected.

## Failures

Errors use the existing application/problem+json structure with a stable code and requestId.

| Status | Typical condition |
| --- | --- |
| 400 | Malformed request, invalid input, unsupported registration role |
| 401 | Invalid login credentials, missing/invalid/expired access token, unusable refresh session |
| 403 | Missing or invalid CSRF token, role lacks permission, disallowed CORS origin |
| 409 | Email already registered |
| 429 | Login attempt limit exceeded |

CORS rejections may be handled directly by Spring's CORS filter. Invalid bearer authentication includes the WWW-Authenticate: Bearer header. Login uses the same failure response for unknown, disabled and incorrect-password accounts. BCrypt strength 12 protects stored passwords and a dummy hash is checked for unknown emails to reduce timing differences.

## Authorization

The customer booking assistant follows the existing CUSTOMER boundary. Its conversation and proposal APIs enforce owner scope. Confirmation also rechecks the account status inside the booking transaction. See [booking assistant authentication](ai-booking-agent.md#tools-and-endpoints).

Spring Security protects the current user profile and reserves /api/customer/** for CUSTOMER, /api/provider/** for PROVIDER and /api/admin/** for ADMIN. These namespaces are authorization boundaries for later features. All other routes are denied unless explicitly permitted. The provider and catalog endpoints enforce resource-level ownership as described in [Service management](service-management.md). Booking and other future endpoints must also enforce resource-level ownership and access checks.

Administrator provisioning is a deliberate database operator action. First register an ordinary account, verify the owner's identity independently, and obtain its user UUID. An authorized operator with database access can promote the verified account and revoke its existing sessions in one transaction. In psql, replace the placeholder with the verified UUID before executing:

```sql
\set account_id 'verified-user-uuid'
BEGIN;
SELECT id, email, role, status FROM users WHERE id = :'account_id'::uuid FOR UPDATE;
UPDATE users SET role = 'ADMIN', updated_at = now()
WHERE id = :'account_id'::uuid AND status = 'ACTIVE';
UPDATE refresh_token_families SET revoked_at = now()
WHERE user_id = :'account_id'::uuid AND revoked_at IS NULL;
COMMIT;
```

Confirm that exactly one active account was updated. The administrator must sign in again. Role changes and administrator account changes remain operator actions. The administrator workspace can enable or disable CUSTOMER and PROVIDER accounts. Disablement revokes active refresh families in the same transaction as the status change and audit record. JWT and refresh validation check the current account and session family. Re-enabling an account requires a fresh login. See [administrator dashboard](admin-dashboard.md#account-and-visibility-policies).

## Persistence and token security

V2 creates users (single constrained role, account status, unique normalized email, BCrypt hash and timestamps), refresh_token_families (account FK, expiry and revocation timestamps), refresh_tokens (SHA-256 hash, family FK and consumption timestamp) and login_attempts (fixed-window throttling counters). V1 remains unchanged.

JWTs use Nimbus HS256, a runtime Base64 signing key of at least 32 random bytes, issuer servicehub and audience servicehub-api. They contain a user UUID, role, session family ID, issued/expiry timestamps and a unique JWT ID. Spring validates the signature, issuer, audience, token type and expiry. The current role, active account and unrevoked family are checked against PostgreSQL on each authenticated request. Logout and replay revoke access immediately for subsequent requests. Rotate the signing key through the environment if compromised, which invalidates existing access tokens. Revoke all affected refresh families if sessions must also be invalidated.

Refresh tokens use 256 bits of cryptographically secure randomness. They are persisted only as SHA-256 hashes. Tokens rotate on each refresh with a seven-day absolute family expiry. The family row is locked in PostgreSQL to serialize rotation and logout. Reuse of a consumed token revokes the entire family, including its newest token.

The database-backed limiter permits five login attempts per normalized email and 30 per client address in a 15-minute fixed window. Successful attempts also count. The address is the server-observed remote address. When deployed behind a trusted proxy, configure the server to derive the client address from that proxy only, with the proxy stripping untrusted forwarding headers. Otherwise clients behind one proxy share an address bucket.

Periodically remove expired refresh families (their tokens are deleted by the FK cascade) and stale login counters using an authorized database maintenance session:

```sql
DELETE FROM refresh_token_families WHERE expires_at < now();
DELETE FROM login_attempts WHERE window_start < now() - interval '1 day';
```

Keep unexpired consumed tokens to detect replay. Email ownership verification, password recovery, multi-factor authentication and broader distributed request limits are future work.
