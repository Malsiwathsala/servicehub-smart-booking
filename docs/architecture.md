# ServiceHub Architecture

ServiceHub is built as a **modular monolith** to keep domain boundaries crisp while avoiding premature microservice complexity.

## Technology Stack

- **Frontend:** React 19, TypeScript 6, Vite 8, Tailwind CSS 3.4
- **Backend:** Java 21, Spring Boot 4.1.2, Spring Web MVC, Spring Security 7, Spring Data JPA (Hibernate 7.4), Bean Validation
- **Database:** PostgreSQL 17, Flyway 12.4
- **Local Infrastructure:** Native PostgreSQL on port 5433
- **Testing:** JUnit 6, MockMvc, native PostgreSQL integration tests, Vitest (planned)

## Backend Module Boundaries

All modules live under `com.servicehub.api`:

| Module | Responsibility | Status |
| --- | --- | --- |
| `common` | Shared infrastructure (`ProblemDetail` handler, `CorrelationIdFilter`, `Clock`, OpenAPI config) | Phase 1 |
| `auth` | Registration, login, JWT access tokens, rotating refresh tokens, logout | Planned (Phase 2) |
| `user` | User accounts, roles, profile updates | Planned (Phase 2) |
| `provider` | Provider profiles, verification, public profiles | Planned (Phase 3) |
| `catalog` | Categories, services CRUD, keyword discovery/filtering | Planned (Phase 3) |
| `availability` | Weekly schedule rules, date exceptions, timezone-aware slot generation | Planned (Phase 4) |
| `booking` | Booking lifecycle, state machine, history, idempotency, double-booking guard | Planned (Phase 4) |
| `review` | Verified booking reviews, provider replies, rating aggregates | Planned (Phase 6) |
| `notification` | In-app notifications and email adapter via `AFTER_COMMIT` events | Planned (Phase 6) |
| `admin` | Moderation queues, category management, platform overview KPIs | Planned (Phase 5) |
| `search` | Future `pgvector` semantic / hybrid search port | Planned (Phase 8) |

### Boundary Rules
1. Modules communicate via public service interfaces and DTOs — never directly through another module's JPA repositories or entities.
2. Cross-module side effects (such as notifications and emails) use Spring application events with `@TransactionalEventListener(phase = AFTER_COMMIT)`.
3. Package-private visibility is preferred for controllers, entities, and repositories.

## Spring Profiles

| Profile | Purpose |
| --- | --- |
| `local` | Default smoke-test profile with datasource auto-configuration disabled (runs without PostgreSQL) |
| `dev` | Local PostgreSQL + Flyway (`ddl-auto=validate`) |
| `test` | Native PostgreSQL integration tests using servicehub_test (`ddl-auto=validate`) |
| `prod` | Strict production settings driven by environment variables |

## Architecture Decision Records

- [ADR-0001: Modular Monolith and Technology Stack](adr/0001-modular-monolith-and-stack.md)
- [ADR-0002: Authentication and Double-Booking Prevention](adr/0002-auth-and-double-booking.md)
