# ServiceHub Progress

Last updated: 2026-12-24
Active branch: `feature/ai-booking-agent` (branched from `main` at `341f288`)

## Completed & Merged Phases (`main`)

| Phase | Summary | Commit / Merge |
| --- | --- | --- |
| Phase 1 | Native PostgreSQL 17 (port `5433`), Flyway (`V1`), core Spring Boot config | `e5148a9` |
| Phase 2 | Authentication & RBAC (HS256 JWT, rotating HttpOnly refresh cookies, CSRF, rate limits) | `a41d3da` |
| Phase 3 | Provider profiles, service categories, management & discovery API (`V3`) | `42a1816` |
| Phase 3.1 | Frontend migrated from TypeScript to JavaScript/JSX (Vite + Tailwind CSS) | `c3d04f8` |
| Phase 4 | Provider availability & concurrency-safe booking engine with GiST exclusion constraints (`V4`) | `1018e91` |
| Phase 5 (5.1–5.12) | Serviva React frontend: design system, landing page, auth, discovery, details, calendar, booking flow, accessibility & QA | `ee809a9` |
| Phase 6.1 | Customer dashboard (appointments, cancellation, rescheduling) | `5b95a4a` |
| Phase 6.2 | Provider dashboard (profile, services, availability, appointments) | `3da5c7b` |
| Phase 7 | Administrator dashboard (users, provider restrictions, categories, analytics, audit, `V5`) | `4c92c04` |
| Phase 8 | Verified customer ratings, reviews, summaries, discovery rating filters & moderation (`V6`) | `f88c3e1` |

## Current Milestone — Phase 9.1 (Uncommitted on `feature/ai-booking-agent`)

**Status:** Complete and verified locally (ready for manual review and commit). **Not yet committed.**

### Implemented Scope
- **AI booking assistant backend (`backend/src/main/java/com/servicehub/api/ai/`):**
  - `AiController`: customer-only `/api/customer/ai/**` endpoints (`/status`, `/conversations`, `/conversations/{id}/messages`, `/actions/{id}`, `/confirm`, `/dismiss`).
  - `AiAssistant`: non-streaming orchestration with virtual threads, timeout enforcement, concurrency permits, sensitive-input/output filtering, English & Sinhala prompt support (`resources/ai/serviva-system.txt`).
  - `AiHistory`: PostgreSQL-backed owner-scoped conversations, sequence/lease management, duplicate `requestId` handling, per-customer/minute and global/day rate buckets, expiry recovery, cascade deletion.
  - `AiTools`: allowlisted Spring AI function tool callbacks (`searchServices`, `getServiceDetails`, `getProviderDetails`, `compareProviders`, `checkAvailability`, `getMyBookings`, `getMyBookingDetails`, `proposeAppointment`).
  - `AiActions`: expiring `CREATE` / `CANCEL` / `RESCHEDULE` proposals, provider-first locking, snapshot/terms/timezone revalidation, transactional execution alongside booking events and stored result recovery.
  - `GeminiModel` & `AiSettings`: Spring AI `2.0.4` Google GenAI starter (`gemini-3.1-flash-lite`, Developer API `v1beta`), single-attempt retry settings, tool allowlist & call-round budgets, safe shutdown cleanup.
- **Database migrations:**
  - `V7__ai_conversations.sql`: `ai_conversations`, `ai_messages`, `ai_usage`.
  - `V8__ai_action_proposals.sql`: `ai_action_proposals`.
- **Supporting updates:**
  - Widened read/snapshot access on `AvailabilityCalculator`, `BookingService`, `CatalogDtos`, `Categories`, `ServiceDiscovery`, `ReviewDtos`, `Reviews`.
  - Updated `backend/pom.xml`, `application.properties` (`spring.ai.model.chat=none`), `.env.example`, `README.md`, and docs (`docs/ai-booking-agent.md`, `docs/adr/0005-booking-assistant.md`, `docs/README.md`, `docs/architecture.md`, `docs/authentication.md`, `docs/booking-engine.md`).

### Fixes Completed in Milestone A
- `backend/src/main/java/com/servicehub/api/ai/GeminiModel.java`: handled checked `Exception` thrown by `model.destroy()` inside `@PreDestroy close()`, logging a safe warning without leaking details and clearing the reference in `finally`.
- `backend/src/test/java/com/servicehub/api/ai/GeminiModelTest.java`: fixed unescaped double quotes in the JSON tool-call test payload string literal.

### Verification Results (2026-12-24)

**Database:** Native PostgreSQL `17.12` on `localhost:5433/servicehub_test` (`V1`–`V8` applied with `success = true`). Zero leftover AI fixture rows verified after tests (`ai_conversations`, `ai_messages`, `ai_action_proposals`, `ai_usage`, and `Phase 9.1 fixture` users all `0`).

**Backend (`mvn -f backend/pom.xml -o -B verify` with JDK 21): `BUILD SUCCESS` — 66 run, 0 failed, 0 errors, 0 skipped**

| Test Suite | Passed | Failed / Errors / Skipped | Notes |
| --- | ---: | ---: | --- |
| `AdminIntegrationTest` | 6 | 0 / 0 / 0 | Native PostgreSQL 17 |
| `AiIntegrationTest` | 6 | 0 / 0 / 0 | **Deterministic fake `AiModel`** + real Postgres/tools/security/transactions |
| `GeminiModelTest` | 2 | 0 / 0 / 0 | **Mocked `GoogleGenAiChatModel`** (no network calls) |
| `AuthenticationIntegrationTest` | 11 | 0 / 0 / 0 | Native PostgreSQL 17 |
| `SecureCookieIntegrationTest` | 1 | 0 / 0 / 0 | MockMvc / security |
| `TokenSecretsTest` | 2 | 0 / 0 / 0 | Unit test |
| `BookingEngineIntegrationTest` | 14 | 0 / 0 / 0 | Native PostgreSQL 17 |
| `ServiceManagementIntegrationTest` | 8 | 0 / 0 / 0 | Native PostgreSQL 17 |
| `GlobalExceptionHandlerTest` | 2 | 0 / 0 / 0 | Unit test |
| `CorrelationIdFilterTest` | 3 | 0 / 0 / 0 | Unit test |
| `FlywayMigrationIntegrationTest` | 2 | 0 / 0 / 0 | Native PostgreSQL 17 |
| `HealthApiTest` | 4 | 0 / 0 / 0 | `local` profile |
| `ReviewIntegrationTest` | 5 | 0 / 0 / 0 | Native PostgreSQL 17 |

**Frontend (unchanged in Milestone A; verified prior to edit):**
- `npm --prefix frontend test`: `16/16` files, `190/190` tests passed.
- `npm --prefix frontend run build`: passed (`dist/assets/index-DYVJ831j.js` `386.68 kB` / `120.34 kB` gzip).

### Mocked vs. Live Gemini API Verification
- **Executed & passing:** `AiIntegrationTest` (deterministic fake `AiModel` wired into the full Spring Boot + PostgreSQL 17 + Spring Security + real tool callbacks + transactional confirmation stack) and `GeminiModelTest` (mocked `GoogleGenAiChatModel` verifying Developer API client construction, unregistered tool rejection, and tool-round budget enforcement).
- **NOT executed:** No live call to the Google Gemini Developer API was made (`GEMINI_API_KEY` was not configured for live smoke testing). Follow the live smoke test procedure in [docs/ai-booking-agent.md](docs/ai-booking-agent.md#verification-and-live-smoke-test) against `servicehub_test` with synthetic data before relying on live Gemini behavior.

## Remaining Tasks & Backlog

### Next Milestone — Phase 9.2 (Not Started)
- Build customer-only Serviva AI booking assistant UI in **JavaScript/JSX** (`/customer/assistant`, linked in `router.jsx`):
  - Conversation list (create, rename, delete, pagination)
  - Message thread (English & Sinhala safe plain-text rendering, structured `PLATFORM_RESULTS` / `CLARIFICATION` / `ACTION_PROPOSAL` cards)
  - Privacy notice and disabled-assistant state handling (`GET /api/customer/ai/status`)
  - Explicit proposal review and confirm/dismiss dialog (sending `address`, `notes`, and cancellation `reason` directly to `/actions/{id}/confirm`)
  - Duplicate-safe `requestId` UUIDs and user-facing handling for `409`, `429`, `503`, `504`
  - Vitest + Testing Library + axe accessibility checks and responsive layout verification

### Known Issues & Deferred Backlog
- **Backend dependency advisories (documented in [docs/frontend-testing-and-quality-assurance.md](docs/frontend-testing-and-quality-assurance.md#dependency-and-security-review)):** `tomcat-embed-core` `11.0.27` (patched `11.0.29`), `spring-boot-security` `4.1.2` (patched `4.1.3`), `spring-security-web` `7.1.2` (patched `7.1.3`). Review and upgrade before public deployment.
- **Frontend dev-only advisory:** `jsdom` `26.1.0` / `parse5` `7.3.0` (zero production findings).
- **Planned backend modules (from `docs/architecture.md` & `docs/ratings-and-reviews.md`):**
  - `notification` (in-app + email adapter via `AFTER_COMMIT` events)
  - `search` (future semantic/hybrid search)
  - Provider replies on customer reviews
- **Minor existing documentation drift:**
  - `docs/architecture.md` line 11 still lists `Vitest (planned)` and line 31 contains a mojibake dash (`ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â`).
  - `FlywayMigrationIntegrationTest` currently checks migrations `1`–`4` explicitly rather than asserting `1`–`8`.
- **Ops & release readiness:** CI/CD workflow, production deployment configuration (`prod` profile), live Gemini smoke test, and physical mobile / Safari / screen-reader QA.
