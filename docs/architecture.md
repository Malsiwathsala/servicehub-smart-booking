# ServiceHub Architecture

ServiceHub is built as a **modular monolith** to keep domain boundaries crisp while avoiding premature microservice complexity.

## Technology Stack

- **Frontend:** React 19, JavaScript (ES6+) and JSX, Vite 8, Tailwind CSS 3.4
- **Backend:** Java 21, Spring Boot 4.1.2, Spring Web MVC, Spring Security 7, Spring Data JPA (Hibernate 7.4), Bean Validation
- **Database:** PostgreSQL 17, Flyway 12.4
- **Local Infrastructure:** Native PostgreSQL on port 5433
- **Testing:** JUnit 6, MockMvc, native PostgreSQL integration tests, Vitest (planned)

## Backend Module Boundaries

All modules live under `com.servicehub.api`:

| Module | Responsibility | Status |
| --- | --- | --- |
| `common` | Shared infrastructure (`ProblemDetail` handler, `CorrelationIdFilter`, `Clock`, OpenAPI config) | Phase 1 |
| `auth` | Registration, login, JWT access tokens, rotating refresh tokens, logout | Implemented (Phase 2) |
| `user` | User accounts, roles, authenticated profile | Implemented (Phase 2) |
| `provider` | Provider profiles and public profiles | Implemented (Phase 3) |
| `catalog` | Categories, services management, keyword discovery/filtering | Implemented (Phase 3) |
| `availability` | Weekly schedule rules, date exceptions, timezone-aware slot generation | Implemented (Phase 4) |
| `booking` | Booking lifecycle, state machine, history, idempotency, double-booking guard | Implemented (Phase 4) |
| `review` | Verified booking reviews, provider replies, rating aggregates | Planned (Phase 6) |
| `notification` | In-app notifications and email adapter via `AFTER_COMMIT` events | Planned (Phase 6) |
| `admin` | Category management in catalog (Phase 3), moderation and KPIs (Phase 5) | Partial (Phase 3) |
| `search` | Future `pgvector` semantic / hybrid search port | Planned (Phase 8) |

### Boundary Rules
1. Modules communicate via public service interfaces and DTOs — never directly through another module's JPA repositories or entities.
2. Cross-module side effects (such as notifications and emails) use Spring application events with `@TransactionalEventListener(phase = AFTER_COMMIT)`.
3. Package-private visibility is preferred for controllers, entities, and repositories.

## Spring Profiles

| Profile | Purpose |
| --- | --- |
| `local` | Default smoke-test profile with datasource auto-configuration disabled (runs without PostgreSQL) |
| `dev` | Local PostgreSQL + Flyway (`ddl-auto=validate`), authentication with local HTTP cookies |
| `test` | Native PostgreSQL integration tests using servicehub_test (`ddl-auto=validate`) |
| `prod` | Database and signing key supplied via environment variables, Secure host-prefixed cookies over HTTPS |

## Authentication and authorization

The auth module uses Spring Security Resource Server with Nimbus HS256 JWTs and a PostgreSQL-backed refresh session. Users have one role (CUSTOMER, PROVIDER or ADMIN), a normalized unique email and an account status. The user module owns its JPA repository and exposes account DTOs to auth.

Access tokens have a 15-minute maximum lifetime and are checked for issuer, audience, signature, timestamps, role, active account and active session family. This database check provides immediate revocation on logout, refresh reuse or account disablement. Refresh tokens are opaque 256-bit random values stored only as SHA-256 hashes, with a seven-day absolute family expiry. Rotation locks the family row before consuming a token. Reuse revokes the family in the same transaction.

Cookie-based authentication POST requests require a Spring Security CSRF token. Production uses Secure, HttpOnly, SameSite=Lax, host-prefixed cookies. Development uses local HTTP cookies. CORS permits explicit origins with credentials. PostgreSQL fixed-window buckets limit login attempts by email and client address. The frontend contract keeps access tokens in memory and obtains new tokens through the refresh endpoint.

See [Authentication API](authentication.md) for operational details.

## Provider and catalog

The provider module exposes account-scoped profile DTOs to catalog. Catalog owns category and service JPA repositories. Management writes enforce JWT-derived ownership and retain archived services for future appointment references. The public read model uses parameterized PostgreSQL joins across service, category, profile and account status, with pg_trgm indexes for literal substring search. V3 seeds the initial seven active categories deterministically. Public and private DTOs expose only the fields required by their respective endpoints.

See [Service management](service-management.md) for the API, visibility and lifecycle rules.

## Availability and booking

Availability owns local weekly periods, absolute exception intervals and on-demand UTC slot generation. Booking owns appointment snapshots, explicit status transitions, event history, idempotency and pending expiry. Both modules coordinate writes using the provider profile row lock. Booking also reads eligible service terms under shared locks and PostgreSQL independently excludes overlapping PENDING and CONFIRMED provider intervals using GiST. The existing Clock abstraction controls time-sensitive policies and deterministic tests.

See [Booking engine](booking-engine.md) for endpoint contracts, timezone handling and concurrency details.

## Architecture Decision Records

- [ADR-0001: Modular Monolith and Technology Stack](adr/0001-modular-monolith-and-stack.md)
- [ADR-0002: Authentication and Double-Booking Prevention](adr/0002-auth-and-double-booking.md)
