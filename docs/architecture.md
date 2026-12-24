# ServiceHub Architecture

ServiceHub is built as a **modular monolith** to keep domain boundaries crisp while avoiding premature microservice complexity.

## Technology Stack

- **Frontend:** React 19, JavaScript (ES6+) and JSX, Vite 8, Tailwind CSS 3.4, React Router 7
- **Backend:** Java 21, Spring Boot 4.1.2, Spring Web MVC, Spring Security 7, Spring Data JPA (Hibernate 7.4), Bean Validation
- **Database:** PostgreSQL 17, Flyway 12.4
- **Local Infrastructure:** Native PostgreSQL on port 5433
- **Testing:** JUnit 6, MockMvc, native PostgreSQL integration tests, Vitest + React Testing Library + axe-core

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
| `review` | Verified booking reviews, public rating aggregates, provider feedback and administrative moderation | Implemented (Phase 8) |
| `notification` | In-app notifications and email adapter via `AFTER_COMMIT` events | Planned |
| `admin` | Account status, provider restrictions, monitoring, reporting and transactional audit | Implemented (Phase 7) |
| `search` | Future semantic or hybrid search | Planned |

### Boundary Rules
1. Modules communicate via public service interfaces and DTOs ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â never directly through another module's JPA repositories or entities.
2. Cross-module side effects (such as notifications and emails) use Spring application events with `@TransactionalEventListener(phase = AFTER_COMMIT)`.
3. Package-private visibility is preferred for controllers, entities, and repositories.

## Frontend architecture and routing

The customer and provider workspaces handle their respective appointment and business workflows. The lazy-loaded administrator workspace adds account access controls, provider restrictions, category management, monitoring and reporting. A role guard protects the workspace, and the API client binds requests to the active account. See [customer dashboard](customer-dashboard.md), [provider dashboard](provider-dashboard.md) and [administrator dashboard](admin-dashboard.md).

Milestone 5.1 establishes the Serviva frontend application shell, using React Router's browser router and nested outlets. The app entry point renders the router once, while feature pages define their own presentation. The route tree includes an application-level error element for rendering failures, an explicit 403 page and a catch-all 404 page.

| Directory | Responsibility |
| --- | --- |
| `src/app/` | Application composition and router provider |
| `src/components/` | Reusable brand, navigation and placeholder components |
| `src/features/` | Auth, services, bookings, customer, provider, admin, reviews and AI assistant pages |
| `src/layouts/` | Public and role-specific dashboard layout foundations |
| `src/lib/` | Public frontend configuration and reusable Fetch client |
| `src/pages/` | Home and system pages |
| `src/routes/` | Browser route tree and workspace navigation definitions |

Use `@/` (Vite alias for `src/`) for imports across directories and relative imports for adjacent modules. All frontend code remains JavaScript and JSX. Add feature-specific business logic within the relevant feature when needed.

| Area | Route paths |
| --- | --- |
| Public | `/`, `/services`, `/services/:serviceId`, `/providers/:providerId`, `/login`, `/register` |
| Customer | `/customer/dashboard`, `/customer/bookings`, `/customer/bookings/:bookingId`, `/customer/assistant`, `/customer/account`, `/customer/booking/review`, `/customer/booking/result/:bookingId`, `/customer/reviews`, `/customer/reviews/:reviewId` |
| Provider | `/provider/dashboard`, `/provider/profile`, `/provider/services`, `/provider/services/new`, `/provider/services/:serviceId`, `/provider/availability`, `/provider/bookings`, `/provider/bookings/:bookingId`, `/provider/reviews` |
| Administrator | `/admin/dashboard`, `/admin/users`, `/admin/users/:id`, `/admin/providers`, `/admin/providers/:id`, `/admin/categories`, `/admin/services`, `/admin/services/:id`, `/admin/bookings`, `/admin/bookings/:id`, `/admin/analytics`, `/admin/account`, `/admin/reviews`, `/admin/reviews/:reviewId` |
| System | `/403`, catch-all 404 |

The workspace roots `/customer`, `/provider` and `/admin` redirect to their dashboard paths. Customer pages load by route and use the existing authenticated client for owner-scoped reads and confirmed changes. Milestone 5.5 adds authentication state and role guards to dashboard URLs. Milestone 5.6 implements the public login and registration pages with the shared authentication context, backend-aligned validation and verified role-based navigation. Backend authorization remains the source of truth.

The public `VITE_API_BASE_URL` configuration defaults to `/api` in `src/lib/config.js`. The Vite development proxy continues forwarding `/api` to the backend. The Fetch client uses this configuration and attaches credentials only to the appropriate API requests. Use `frontend/.env.local` to override the public URL if necessary and keep credentials outside all `VITE_` variables. Production hosting must provide an SPA history fallback to `index.html` for frontend routes while proxying API requests separately.

Milestone 5.2 adds semantic light-theme tokens in `src/index.css` and the Tailwind theme, and reusable primitives under `src/components/ui/`. Public and dashboard layout foundations share these tokens and components. The development-only `/design-system` route previews the primitives; its page is lazy-loaded in development and excluded from production routing. See [design-system documentation](design-system.md).

Milestone 5.3 integrates `PublicHeader` and `PublicFooter` into `PublicLayout`. The header uses authentication-aware navigation with active route states and a mobile disclosure below the `lg` breakpoint. The disclosure closes on link selection, Escape, focus leaving the header or a change to desktop width. Public navigation focuses the main content after pathname changes. Scroll padding accounts for the sticky header. The header scrolls naturally on short landscape viewports. The flex layout keeps the footer at the bottom on short pages while permitting normal scrolling on long pages. Footer links use only implemented routes. Dashboard layouts remain separate and share authentication account actions.

Milestone 5.4 implements the home page as a composition of landing feature components in `src/features/landing/`. The hero submits a trimmed search to `/services?q=...`, category cards navigate with seeded `categoryId` values, and the provider CTA supplies `/register?role=PROVIDER`. These are navigation contracts for milestones 5.6 and 5.7. The home page uses static category presentation and a locally authored, lightweight SVG illustration while booking UI remains future work. See [landing page documentation](landing-page.md).

Milestone 5.7 connects the public services route to the catalog API. URL parameters hold committed search and filter state, while the server handles filtering, sorting, visibility and pagination. Reusable service cards and independent category/result request states render the public DTOs without requiring authentication. See [service discovery](service-discovery.md).

Milestone 5.8 connects public service details and provider profiles to the catalog and provider APIs. The pages reuse public request cancellation, presentation utilities and ServiceCard. Provider profiles load a bounded six-service preview using the providerId discovery filter. The service booking summary initially included a disabled booking action. See [service details and provider profiles](service-details-and-provider-profiles.md).

Milestone 5.9 integrates appointment availability within the public service details page. The calendar discovers the backend scheduling timezone, maintains provider-local civil dates and consumes only the public slot response. Cancellable date requests and refresh reconciliation protect the in-memory slot selection. Booking creation is connected in milestone 5.10. See [appointment availability](appointment-availability.md).

Milestone 5.10 adds customer-guarded booking review and result routes within the public layout. A versioned tab-scoped draft stores public slot and service context. Revalidation, explicit idempotent submission and owner-scoped result retrieval use the shared API client. See [appointment booking flow](appointment-booking-flow.md).

Milestone 5.11 uses route-level lazy loading for discovery, service details, provider profiles and booking review/result. The route tree sets document titles. Public and workspace layouts provide skip links and distinguish pathname navigation from query-only updates so search and filters retain keyboard focus. See [frontend quality and accessibility](frontend-quality-and-accessibility.md) for the audit and verification scope.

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
- [ADR-0003: Administrative access and catalog restrictions](adr/0003-administrative-controls.md)
- [ADR-0004: Verified review lifecycle](adr/0004-verified-review-lifecycle.md)
- [ADR-0005: Booking assistant and explicit confirmation](adr/0005-booking-assistant.md)

The [booking assistant](ai-booking-agent.md) uses the existing catalog and booking services through a bounded Spring AI tool allowlist. Conversation generation and appointment confirmation use separate transaction boundaries.

See [Frontend authentication](frontend-authentication.md) for session lifecycle, CSRF, route guards and testing.
