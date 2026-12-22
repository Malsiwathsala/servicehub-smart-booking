# ADR-0002: Authentication and Double-Booking Prevention

- **Status:** Accepted
- **Date:** 2026-12-21

## Context
ServiceHub handles authenticated bookings across `CUSTOMER`, `PROVIDER`, and `ADMIN` roles and must guarantee zero overlapping active appointments under concurrent load.

## Decision

### Authentication (Implemented in Phase 2)
- Issue short-lived (15-minute) **JWT access tokens** using Spring Security OAuth2 Resource Server (Nimbus), held **in memory only** on the client.
- Issue opaque random **refresh tokens** stored as SHA-256 hashes in PostgreSQL (`refresh_tokens`), delivered in `HttpOnly; SameSite=Lax; Path=/api/v1/auth` cookies (`Secure` in production).
- Rotate refresh tokens on every refresh and revoke the entire token family on reuse detection.
- Hash passwords with `BCryptPasswordEncoder` (strength 12).

### Double-Booking Prevention (Implemented in Phase 4)
Enforce correctness in three layers:
1. Application-level slot validation in the provider's IANA timezone (`ZoneId`), respecting buffers and minimum lead time.
2. **PostgreSQL `btree_gist` exclusion constraint** on `bookings`:
   `EXCLUDE USING gist (provider_id WITH =, time_range WITH &&) WHERE (status IN ('PENDING', 'CONFIRMED'))`.
   Map SQLSTATE `23P01` to HTTP `409 Conflict` (`SLOT_UNAVAILABLE`).
3. Client-supplied `Idempotency-Key` header persisted with a unique `(customer_id, idempotency_key)` constraint to safely absorb network retries.

## Consequences
- Immune to `localStorage` XSS token theft and concurrent booking race conditions.
- Requires same-origin reverse proxying in production (or careful cookie configuration) so `SameSite=Lax` cookies work seamlessly.
