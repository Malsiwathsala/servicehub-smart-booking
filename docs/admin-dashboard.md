# Serviva administrator dashboard

The administrator workspace uses lazy React Router routes, the shared responsive dashboard layout, and the existing authenticated API client. Every request is scoped to the active administrator account. The Spring Security ADMIN rule protects all administrator API paths. PostgreSQL projections expose explicit response fields, and audit and analytics use dedicated services in the administrator module.

| Workspace | Route | API |
| --- | --- | --- |
| Overview and recent audit | `/admin/dashboard` | `GET /api/admin/dashboard`, `GET /api/admin/audit` |
| Users and details | `/admin/users`, `/admin/users/:id` | `GET /api/admin/users`, `GET /api/admin/users/{id}`, `PATCH /api/admin/users/{id}/status` |
| Providers and details | `/admin/providers`, `/admin/providers/:id` | `GET /api/admin/providers`, `GET /api/admin/providers/{id}`, `PATCH /api/admin/providers/{id}/restriction` |
| Categories | `/admin/categories` | `GET/POST /api/admin/categories`, `GET/PUT /api/admin/categories/{id}`, `PATCH /api/admin/categories/{id}/status`, `GET /api/admin/categories/by-slug/{slug}` |
| Services and details | `/admin/services`, `/admin/services/:id` | `GET /api/admin/services`, `GET /api/admin/services/{id}` |
| Appointments and history | `/admin/bookings`, `/admin/bookings/:id` | `GET /api/admin/bookings/monitor`, `GET /api/admin/bookings/{id}` |
| Analytics | `/admin/analytics` | `GET /api/admin/analytics` |
| Account | `/admin/account` | Existing authenticated profile |
| Review moderation | `/admin/reviews`, `/admin/reviews/:reviewId` | `GET /api/admin/reviews`, `GET /api/admin/reviews/{id}`, `PATCH /api/admin/reviews/{id}/moderation` |

The existing `GET /api/admin/bookings` list retains its filtering, paging and response shape. Private customer address, notes and reasons are redacted. The monitoring list and detail use smaller response models. The detail includes a historical service snapshot, current provider zone with UTC fallback, and the latest 100 lifecycle events. Administrators can navigate between related records. Appointment changes remain with the owners and existing booking engine.

## Account and visibility policies

- Users can be searched by name and email and filtered by role or account status. Administrators can enable or disable a customer or provider account with a reason. The mutation takes an account row lock, updates its status, revokes refresh families on disablement, and records the result atomically. Old access and refresh tokens remain unusable after re-enabling. All administrator accounts are exempt from workspace status changes. The [operator provisioning process](authentication.md#authorization) controls administrator access and role changes.
- Provider profile details show account status and profile status separately, together with administrative restriction and counts of associated services and appointments. Restricting a profile removes its public profile, service discovery, service detail, slot and new-booking eligibility. The restriction also blocks rescheduling when the booking engine must revalidate public eligibility. Existing booking history and eligible cancellation or lifecycle actions remain accessible to active owners. Provider profile updates cannot change the administrative flag.
- Categories use the existing name, description, slug and visibility rules. The seven seeded identifiers are preserved. Category slugs remain unique. Changing category visibility affects the public catalog and provider category choices. Existing references stay intact.
- Service monitoring is read-only. Administrators can search and filter by status, provider and category, inspect related records, and open eligible public listings. Independent service-level moderation and edits to provider business terms are outside this policy.
- Sensitive UI actions require confirmation. A request uses the expected account ID and a write lock in the client. After an interrupted response, the UI performs an authorized read before allowing another attempt. Category creation uses the unique slug for reconciliation. No administrative data is stored in browser persistence.

## Reporting and audit

Overview totals come directly from database aggregates. Active accounts include any role. Public provider profiles satisfy profile status, administrative restriction and account eligibility. Active service totals represent stored service status. Category and service totals include hidden or archived records. Appointment totals use persisted statuses, including pending holds until the booking engine records their expiry.

Analytics default to 30 UTC dates and allow up to 90 inclusive dates. Daily trends count new registrations, provider profiles and bookings by creation date. Appointment status and completed booking snapshot value are scoped to bookings created inside that date range. User roles and service status and category distributions are platform-wide. Categories are ranked by service count, with up to 30 shown. Completed booking values are grouped by currency and represent the stored booking terms.

Audit records capture administrator, operation, target, timestamp, applicable reason and safe status transition. Category creation and edits are recorded. Booking lifecycle events are stored separately. The application exposes up to 20 recent audit records and has no audit mutation endpoints. Use operational reasons without private information.

## Migration and verification

V5 adds the default-false provider restriction flag, audit table and date indexes. Flyway validates and applies the migration in the native PostgreSQL test environment. V1–V4 remain unchanged. Development database migration requires operator approval before launching the updated development profile against that database.

Install and verify the frontend with `npm.cmd --prefix frontend ci`, `npm.cmd --prefix frontend test -- --maxWorkers=1 --testTimeout=15000` and `npm.cmd --prefix frontend run build`. Use Java 21 and the existing test credentials to run `mvn -f backend/pom.xml clean verify`. Point the live integration API explicitly at `jdbc:postgresql://localhost:5433/servicehub_test`. Provision a disposable administrator through the existing operator process. Remove only fixtures created for this verification. OpenAPI describes administrator endpoints under Platform administration and the existing category and booking groups.

V5 applied successfully from V4 on PostgreSQL 17.12, and Maven passed all 53 tests. The integration tests cover access boundaries, permanent session revocation, audit rollback, provider restriction enforcement, category filtering, redacted appointment monitoring and UTC analytics. Clean npm installation, the production build and all 178 frontend tests passed, including 14 administrator tests.

The live Edge administrator workflow passed 80 checks, and ten axe scans reported no violations. Seven administrator screens were checked at widths from 320 to 1920 CSS pixels. The dashboard also passed native 200% and 400% zoom checks, keyboard navigation, dialog focus and reduced-motion checks. This verification did not cover physical devices, Safari or screen readers.

Separate Edge runs passed 73 provider workspace, 50 customer workspace and 213 public and booking regression checks. Verification covered original booking creation, idempotent recovery, customer cancellation and rescheduling, all four provider lifecycle actions and ownership boundaries. Controlled past appointments were used for completion and historical monitoring checks. After cleanup, PostgreSQL reported all seven seeded category identifiers and zero Phase 7 user, provider, service, category, booking, lifecycle or audit records.

Previously documented dependency advisories remain open. See the [dependency review](frontend-testing-and-quality-assurance.md#dependency-and-security-review).
