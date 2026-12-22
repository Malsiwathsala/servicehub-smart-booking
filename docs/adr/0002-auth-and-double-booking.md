# ADR-0002: Authentication and Double-Booking Prevention

- **Status:** Accepted
- **Date:** 2026-12-21

## Context
ServiceHub handles authenticated bookings across `CUSTOMER`, `PROVIDER`, and `ADMIN` roles and must guarantee zero overlapping active appointments under concurrent load.

## Decision

### Authentication (Implemented in Phase 2)
- Issue short-lived (15-minute) **JWT access tokens** using Spring Security OAuth2 Resource Server (Nimbus), held **in memory only** on the client.
- Issue opaque random **refresh tokens** stored as SHA-256 hashes in PostgreSQL (`refresh_tokens`), delivered in HttpOnly, SameSite=Lax cookies. Local HTTP uses Path=/api/auth. Production uses __Host-servicehub_refresh with Secure and Path=/ to prevent subdomain cookie injection.
- Rotate refresh tokens on every refresh and revoke the entire token family on reuse detection.
- Hash passwords with `BCryptPasswordEncoder` (strength 12). Require CSRF tokens on browser authentication POST requests, explicit credentialed CORS origins, normalized unique emails, and PostgreSQL-backed login throttling. Verify account status, role and refresh-family status when accepting access tokens. Public registration supports CUSTOMER and PROVIDER only; an operator provisions ADMIN through controlled database promotion.

### Double-Booking Prevention (Implemented in Phase 4)
Enforce correctness in three layers:
1. Application-level slot validation in the provider's IANA timezone (`ZoneId`), respecting working periods, unavailability, the configurable slot grid and future-only starts. A provider profile row lock coordinates availability and booking writes.
2. **PostgreSQL `btree_gist` exclusion constraint** on `bookings`:
   `EXCLUDE USING gist (provider_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status IN ('PENDING', 'CONFIRMED'))`.
   Map SQLSTATE `23P01` to HTTP `409 Conflict` (`SLOT_UNAVAILABLE`).
3. Optional client-supplied `Idempotency-Key` header persisted with a unique `(customer_id, idempotency_key)` constraint to safely absorb network retries.

## Consequences
- Keeping access tokens in memory reduces persistence of exposed credentials. CSRF protection, short lifetimes and refresh-family revocation reduce session abuse. The exclusion constraint protects against concurrent booking conflicts.
- Requires same-origin reverse proxying in production (or careful cookie configuration) so `SameSite=Lax` cookies work seamlessly.
