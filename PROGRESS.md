# ServiceHub Progress

Last updated: 2026-12-24
Active branch: `feature/testing-security-deployment` (branched from `main` at `78dfbe7`)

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
| Phase 9 (9.1–9.3) | Serviva AI booking assistant backend + frontend + regression & browser QA (live Gemini deferred) | `78dfbe7` |

## Completed on `feature/ai-booking-agent`

### Phase 9.1 — AI Booking Assistant Backend (Committed: `746e194`)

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

### Phase 9.2 — Serviva AI Booking Assistant Frontend (Committed: `709db34`)

#### Implemented Scope (JavaScript & JSX only)
- Added protected customer-only route `/customer/assistant` and **AI Assistant** navigation link in [router.jsx](frontend/src/routes/router.jsx) (lazy-loaded chunk).
- Created `frontend/src/features/assistant/`:
  - `assistantApi.js`: validated wrappers over `/api/customer/ai/**` using the existing authenticated `api` client, UUID `requestId` generator, and friendly error mapping (`400`, `401`, `403`, `404`, `409`, `429`, `502`, `503`, `504`, network).
  - `ConversationSidebar.jsx`: create, select, paginated `Load more`, rename dialog, and confirmed delete dialog, with collapsible mobile drawer.
  - `AssistantCards.jsx`: safe plain-text structured cards for `SERVICES`, `SERVICE`, `PROVIDER`, `COMPARISON`, `AVAILABILITY`, `BOOKINGS`, and `BOOKING` (no HTML injection, `Unrated` preserved for null ratings, separate currencies displayed cleanly, links to existing Serviva routes).
  - `ActionProposalCard.jsx`: fetches authoritative state from `GET /api/customer/ai/actions/{id}`, displays exact terms, timezone, and expiry, provides **Dismiss**, and opens an explicit confirmation `<Dialog>` collecting `address`, `notes`, or cancellation `reason` directly for `/confirm` (never through chat).
  - `AssistantPage.jsx`: URL-persisted `?conversation=` restore, privacy notice banner, disabled-AI handling, welcome screen with 5 suggested prompts, English & Sinhala support, auto-scroll respecting `prefers-reduced-motion`, screen-reader live announcements, duplicate-submission prevention, stale-response protection across conversation switches, and safe retry semantics (`requestId` reused on network retry; fresh UUID on `409`/`504`).
  - `AssistantPage.test.jsx`: 9 comprehensive Vitest + Testing Library + `axe-core` tests.
- Updated `README.md`, `docs/ai-booking-agent.md`, and `docs/architecture.md`.

#### Verification Results (Phase 9.2 — 2026-12-24)
- **Frontend tests (`npm --prefix frontend test`):** `17/17` test files, **`199/199` passed** (`22.24s`), including `AssistantPage.test.jsx` (`9/9` passed, `0` `axe-core` violations).
- **Frontend production build (`npm --prefix frontend run build`):** passed (`3.43s`; lazy `AssistantPage` chunk `43.62 kB` / `12.33 kB` gzip; entry bundle `387.18 kB` / `120.51 kB` gzip).
- **Backend verification (`mvn -f backend/pom.xml -o -B verify`, JDK 21, PostgreSQL `17.12` port `5433`):** `BUILD SUCCESS` — **`66/66` passed, `0` failed, `0` errors, `0` skipped** (`1:28 min`).
- **Mocked vs. live AI verification:** All frontend and backend AI tests use **mocked API responses / deterministic fake `AiModel` / mocked `GoogleGenAiChatModel`**. Live Google Gemini Developer API smoke testing has **not** been executed yet.

### Phase 9.3 — AI Booking Agent Integration and Final Verification (Uncommitted on `feature/ai-booking-agent`)

**Status:** Automated regression suites, frontend reliability fix, real headless Edge browser verification (plus 4 UI/layout fixes), and live HTTP smoke testing are complete. **Remaining blocker before marking Phase 9 complete:** Live Google Gemini Developer API verification (`GEMINI_API_KEY` / `AI_ENABLED` unset locally).

#### Changes Added in Phase 9.3
- `backend/src/test/java/com/servicehub/api/ai/AiIntegrationTest.java`: verified foreign users receive `404` on `/actions/{id}/dismiss`, owners can dismiss (`204`), and dismissed proposals cannot be confirmed (`409`) with zero bookings created.
- `frontend/src/features/assistant/AssistantPage.test.jsx`: verified `ADMIN` is blocked from `/customer/assistant` (`Access denied`), `RESCHEDULE` confirmation dialog sends address directly to `/confirm`, and double-clicks issue only one confirmation request.
- `frontend/src/features/services/PublicResourcePages.test.jsx`: fixed intermittent `Found multiple elements with the text: Colombo` race condition (both `profile.city` and `service.serviceLocation` are `'Colombo'`) by scoping the `profile.city` assertion to the provider header container (`within(heading.parentElement)`).
- `frontend/src/features/assistant/AssistantCards.jsx`, `AssistantPage.jsx`, `ActionProposalCard.jsx`: fixed 4 UI issues caught during real Edge visual inspection (narrow service card title letter-by-letter wrapping, shrunk composer `<Textarea>`, duplicate icon inside Privacy notice alert, and cramped fixed desktop chat pane height).

#### Verification Results (Phase 9.3 — 2026-12-24)
- **Automated backend (`mvn -f backend/pom.xml -o -B verify`, JDK 21, PostgreSQL `17.12` port `5433`):** `BUILD SUCCESS` — **`66/66` passed, `0` failed, `0` errors, `0` skipped**.
  - *Mocked AI tests:* `AiIntegrationTest` (`6/6`, deterministic fake `AiModel` + real PostgreSQL/security/tools/transactions) and `GeminiModelTest` (`2/2`, mocked `GoogleGenAiChatModel`).
- **Automated frontend (`npm --prefix frontend test`, mocked API):** **`17/17` files, `200/200` passed in a single run** (`40.69s`), including `PublicResourcePages.test.jsx` (`19/19`) and `AssistantPage.test.jsx` (`10/10`, `0` `axe-core` violations).
- **Frontend production build (`npm --prefix frontend run build`):** **Passed** (`8.10s`; lazy `AssistantPage` chunk `43.18 kB` / `12.18 kB` gzip; entry `387.18 kB` / `120.49 kB` gzip).
- **Real browser verification (headless Microsoft Edge via cached `playwright-core`, `.cache/phase-9.3/browser.mjs`):** **Passed**
  - *Live API + PostgreSQL (`AI_ENABLED=false`):* guest redirect to `/login`, customer login preserving `/customer/assistant` return URL, Privacy notice & disabled-AI banner, disabled Send button, conversation create → rename to Sinhala+English (`කොළඹ සේවා — Colombo QA`) → full reload restore (`?conversation=`) → delete, mobile drawer toggle at `375px`.
  - *Mocked AI card/proposal UI pass:* English & Sinhala bubbles, structured service/availability cards, `Create appointment` proposal card, dialog open & `Escape` close.
  - **`9/9` assertions passed, `0/12` horizontal overflows** across `320`, `375`, `768`, `1024`, `1440`, and `1920px`, **`0` WCAG 2.0/2.1/2.2 A/AA `axe-core` violations** on both `assistant-live-1440` and `assistant-cards-1440`. Only console error was the expected pre-login `401` session refresh check.
  - Screenshots visually inspected after applying the 4 UI fixes; confirmed clean alignment, full-width composer, readable Sinhala, and zero clipping.
- **Database cleanup verified:** `leftover_phase93_users = 0`, `leftover_ai_convs = 0` in `servicehub_test`. Temporary QA servers stopped.
- **Live Gemini API integration tests:** **PENDING (Blocked — Not executed)** — `AI_ENABLED` and `GEMINI_API_KEY` are not configured in `.env` or process environment.

## Completed on `feature/testing-security-deployment`

### Phase 10.1 — Complete System Testing and Bug Fixing (Committed: `bca80e4`)

### Implemented Changes
- `backend/src/test/java/com/servicehub/api/FlywayMigrationIntegrationTest.java`: updated migration assertion from `contains("1", "2", "3", "4")` to `containsExactly("1", "2", "3", "4", "5", "6", "7", "8")`.

### Verification Results (Phase 10.1 — 2026-12-24)
- **Backend (`mvn -f backend/pom.xml -o -B verify`, JDK 21, PostgreSQL `17.12` port `5433`):** `BUILD SUCCESS` — **`66/66` passed, `0` failed, `0` errors, `0` skipped** (`1:19 min`).
  - *Note:* AI tests use deterministic fake `AiModel` (`AiIntegrationTest` `6/6`) and mocked `GoogleGenAiChatModel` (`GeminiModelTest` `2/2`). Live Gemini API tests were **not** executed (deferred).
- **Frontend (`npm --prefix frontend test`, mocked API):** **`17/17` files, `200/200` passed in one run** (`39s` total including build).
- **Frontend production build (`npm --prefix frontend run build`):** **Passed** (`3.85s`; lazy `AssistantPage` chunk `43.18 kB` / `12.18 kB` gzip; entry `387.18 kB` / `120.49 kB` gzip).
- **Multi-role E2E browser testing (headless Microsoft Edge via cached `playwright-core`, `.cache/phase-10.1/e2e.mjs`):**
  - **`16/16` checks passed** across Public, Customer, Provider, and Admin journeys against live Spring Boot + PostgreSQL `17.12` (`servicehub_test`, `AI_ENABLED=false`).
  - Verified live DB state: review submission persisted (`PUBLISHED`), customer booking created (`PENDING`), provider confirmed appointment via UI (`CONFIRMED`), customer blocked from `/admin` & `/provider` (`/403`), AI Assistant safe disabled state (`AI_ENABLED=false`).
  - **`0/84` horizontal overflows** across `14` surfaces × `6` viewports (`320`, `375`, `768`, `1024`, `1440`, `1920px`).
  - **`0` WCAG 2.0/2.1/2.2 A/AA `axe-core` violations** across landing, discovery, service details, customer dashboard, provider dashboard, admin dashboard, and admin reviews.
  - Console errors: only the 6 expected pre-login `401 (Unauthorized)` refresh probes across unauthenticated browser contexts (`0` JS/React/5xx errors).
  - Cleanup verified: `CLEANUP_LEFTOVER_USERS=0`. Temporary QA servers stopped.

### Phase 10.2 — Security Hardening and Dependency Updates (Committed: `e4aa0b1`)

#### Changes Implemented
- **Backend dependency upgrade (`backend/pom.xml`):** Upgraded `spring-boot-starter-parent` **`4.1.2` → `4.1.4`** (exact target line for Spring AI `2.0.4`), resolving all 3 previously reported backend advisories via the official BOM (no manual overrides):
  - `tomcat-embed-core`: `11.0.27` → **`11.0.30`** (`GHSA-hjgg-fgrg-v37h` / `CVE-2026-118028`, patched `11.0.29+`)
  - `spring-boot-security`: `4.1.2` → **`4.1.4`** (`GHSA-qrf8-rpgm-gx6r` / `CVE-2026-59414`, patched `4.1.3+`)
  - `spring-security-web`: `7.1.2` → **`7.1.4`** (`GHSA-jvvm-h938-83p5` / `CVE-2026-59273`, patched `7.1.3+`)
  - `postgresql`: `42.7.14` → **`42.7.15`**
- **HTTP security headers (`SecurityConfig.java`):** Added `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`, and `Strict-Transport-Security: max-age=31536000 ; includeSubDomains` (on HTTPS responses). Preserved existing `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, CSRF, CORS, and cookie controls.
- **Production profile hardening (`application-prod.properties`):** Disabled OpenAPI/Swagger (`springdoc.api-docs.enabled=false`, `springdoc.swagger-ui.enabled=false`), explicitly kept AI disabled (`spring.ai.model.chat=none`), hid stack traces/messages/binding errors, enabled `server.forward-headers-strategy=framework`, enabled health probes, disabled multipart uploads (`spring.servlet.multipart.enabled=false`), and added bounded header/swallow limits (`16KB` / `2MB`).
- **Security regression tests (`SecurityHeadersAndProdConfigTest.java`):** Added 2 tests verifying hardened HTTPS headers and production profile security properties.
- **Docs (`docs/architecture.md`):** Updated Spring Boot version to `4.1.4` and fixed the mojibake dash on line 31.

#### Audits & Verification Results (Phase 10.2 — 2026-12-25)
- **Secret scan (tracked files):** `0` credential or private-key matches.
- **Frontend npm audit:**
  - `npm --prefix frontend audit --omit=dev`: **`0` production vulnerabilities.**
  - `npm --prefix frontend audit`: `2` dev-only high findings from `jsdom@26.1.0` → `parse5@7.3.0` (`GHSA-wp8c-jm64-5g84`). Fix requires breaking major upgrade to `jsdom@31.3.0`; deferred without `--force`.
- **Backend (`mvn -f backend/pom.xml -B verify`, JDK 21, PostgreSQL `17.12` port `5433`):** `BUILD SUCCESS` — **`68/68` passed, `0` failed, `0` errors, `0` skipped** (`3:50 min`).
- **Frontend (`npm --prefix frontend test`, mocked API):** **`17/17` files, `200/200` passed** (`15.25s`).
- **Frontend production build (`npm --prefix frontend run build`):** **Passed** (`3.52s`; lazy `AssistantPage` `43.18 kB` / `12.18 kB` gzip; entry `387.18 kB` / `120.49 kB` gzip).
- **Browser smoke test against hardened Spring Boot `4.1.4` API:** **`16/16` checks passed, `0/84` horizontal overflows, `0` `axe-core` violations, `CLEANUP_LEFTOVER_USERS=0`**. Temporary QA servers stopped.

### Phase 10.3 — Performance and Reliability Optimization (Committed: `b1b8a87`)

#### Baseline Benchmarks (`servicehub_test`, PostgreSQL `17.12`, JDK 21, local loopback)
- **Cold backend startup:** `16,494 ms` (`16.5 s`), RSS `453.7 MB` → post-bench `468.1 MB`.
- **Cold `/api/services?page=0&size=12`:** `120 ms`.
- **Warmed-up API latency & throughput (0 errors across all runs):**
  - `GET /api/health`: `c=1` avg `3.45 ms` / p95 `5.41 ms` (`65.5 rps`); `c=5` avg `3.01 ms` / p95 `5.14 ms` (`295.5 rps`); `c=10` avg `3.07 ms` / p95 `5.31 ms` (`254.2 rps`); `c=20` avg `4.04 ms` / p95 `11.99 ms` (`269.5 rps`).
  - `GET /api/services?page=0&size=12`: `c=1` avg `5.36 ms` / p95 `11.62 ms` (`113.2 rps`); `c=5` avg `8.35 ms` / p95 `28.80 ms` (`211.6 rps`); `c=10` avg `6.06 ms` / p95 `13.69 ms` (`272.4 rps`); `c=20` avg `6.60 ms` / p95 `11.47 ms` (`254.1 rps`).
  - `GET /api/categories`: `c=1` avg `10.63 ms` / p95 `6.89 ms` (`73.6 rps`); `c=5` avg `5.20 ms` / p95 `7.95 ms` (`208.3 rps`); `c=10` avg `4.76 ms` / p95 `6.98 ms` (`221.2 rps`).
- **`EXPLAIN ANALYZE` (rolled-back synthetic 200 active services / 10 providers):** `1.977 ms` execution (`top-N heapsort Memory: 26kB`). All existing partial B-tree, `pg_trgm` GIN, and GiST exclusion indexes were audited and confirmed appropriate — **no speculative Flyway migrations added**.

#### Changes Applied
- **`backend/src/main/resources/application-prod.properties`:** Added graceful shutdown (`server.shutdown=graceful`, `spring.lifecycle.timeout-per-shutdown-phase=20s`), explicit HikariCP pool bounds (`maximum-pool-size=10`, `minimum-idle=2`, `connection-timeout=10000`, `idle-timeout=300000`, `max-lifetime=1800000`), JDBC fetch batching (`hibernate.jdbc.fetch_size=50`), and HTTP JSON compression (`server.compression.enabled=true`, `min-response-size=1024`).
- **`backend/src/test/java/com/servicehub/api/SecurityHeadersAndProdConfigTest.java`:** Added assertions for graceful shutdown, HikariCP pool size, and compression configuration.

#### Verification Results (Phase 10.3 — 2026-12-25)
- **Backend (`mvn -f backend/pom.xml -o -B verify`):** `BUILD SUCCESS` — **`68/68` passed, `0` failed, `0` errors, `0` skipped** (`1:05 min`).
- **Frontend (`npm --prefix frontend test`):** **`17/17` files, `200/200` passed** (`24s` incl. build).
- **Frontend production build (`npm --prefix frontend run build`):** **Passed** (`3.32s`; entry `387.18 kB` / `120.49 kB` gzip; lazy `AssistantPage` `43.18 kB` / `12.18 kB` gzip — unchanged from baseline).
- **Browser smoke test (`dev` profile, `servicehub_test`, `AI_ENABLED=false`, `.cache/phase-10.1/e2e.mjs`):** **`16/16` checks passed, `0/84` horizontal overflows, `0` `axe-core` violations, `CLEANUP_LEFTOVER_USERS=0`**.
- **Production profile live checks (`--spring.profiles.active=prod`, `servicehub_test`, `AI_ENABLED=false`):**
  - OpenAPI/Swagger disabled: `/v3/api-docs` → **`HTTP 404`**, `/swagger-ui.html` → **`HTTP 404`**.
  - Actuator health: `/actuator/health` → **`HTTP 200`** (`{"groups":["liveness","readiness"],"status":"UP"}`).
  - **Actual HTTP gzip compression (`GET /api/categories`):** `1,168` chars uncompressed → **`402` bytes** with `Content-Encoding: gzip` (**`65.6%` reduction**); `Vary` includes `accept-encoding`; `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy` confirmed on live response.
  - **HikariCP initialization verified in startup logs:** `maximumPoolSize=10`, `minimumIdle=2`, `connectionTimeout=10000`, `idleTimeout=300000`, `maxLifetime=1800000`, `HikariPool-1 - Start completed`.
  - **Before (`dev`) vs. After (`prod` w/ gzip + HikariCP DEBUG logs) benchmarks (`0` errors across all runs):**
    - RSS: `453.7 → 468.1 MB` (`dev`) vs. `442.5 → 451.2 MB` (`prod`).
    - Startup: `16.5 s` (`dev`) vs. `43.0 s` (`prod` with HikariCP DEBUG logging).
    - `GET /api/services?page=0&size=12` (`c=10`): `avg 6.06 ms / p95 13.69 ms (272.4 rps)` (`dev`) vs. `avg 14.99 ms / p95 42.26 ms (107.9 rps)` (`prod`).
    - `GET /api/categories` (`c=10`): `avg 4.76 ms / p95 6.98 ms (221.2 rps)` (`dev`) vs. `avg 11.87 ms / p95 18.43 ms (109.6 rps)` (`prod` gzip).
  - **Graceful shutdown limitation:** `server.shutdown=graceful` and `20s` timeout are configured and asserted in unit/config tests. Live POSIX `SIGTERM` in-flight drain was **not executed** on Windows because PowerShell `Stop-Process` terminates processes abruptly (`TerminateProcess`); verify live `SIGTERM` drain in Linux/staging during Phase 10.4.
- **Reserved for Phase 10.4:** CI/CD workflow, production deployment, HTTPS reverse-proxy CSP for SPA assets, live `SIGTERM` graceful-shutdown verification, and deferred live Gemini API verification.

### Phase 10.4.1 — CI/CD Pipeline Setup (Uncommitted on `feature/testing-security-deployment`)

**Status:** Complete and verified locally (ready for manual review, commit, and push for remote GitHub Actions verification). **Not yet pushed or executed on GitHub-hosted runners.**

#### Implemented Changes
- **`.github/workflows/ci.yml`:** Native PostgreSQL 17 CI workflow (no Docker) with least-privilege `contents: read`, concurrency cancellation, triggers on `push` (`main`, `feature/**`), `pull_request` (`main`), and `workflow_dispatch`:
  - `backend` job (`ubuntu-24.04`, `timeout-minutes: 15`): Temurin JDK 21, Maven cache, native PostgreSQL 17 on port `5433` with restricted `servicehub_test` role & masked ephemeral CI password, `AI_ENABLED=false`, `mvn -f backend/pom.xml -B verify`, uploads `backend-test-reports` and `backend-jar` (14-day retention).
  - `frontend` job (`ubuntu-24.04`, `timeout-minutes: 10`): Node 22 LTS, npm cache, `npm --prefix frontend ci`, `npm --prefix frontend audit --omit=dev` (fails CI on production vulnerabilities), full audit JSON report (`frontend-audit-report`, includes deferred dev-only `jsdom`/`parse5`), `npm --prefix frontend test`, `npm --prefix frontend run build`, uploads `frontend-dist`.
- **`docs/deployment.md`:** Platform-independent deployment guide covering required artifacts, production env vars, PostgreSQL/Flyway requirements, HTTPS/reverse-proxy/CSP headers, health/readiness probes, verification steps, rollback strategy, security scanning policy, GitHub Actions viewing instructions, and outstanding production-readiness items.
- Updated `docs/README.md` and `README.md`.

#### Local Validation & Regression Results (Phase 10.4.1 — 2026-12-28)
- **Workflow validation (`actionlint v1.7.12`):** **`0` parse errors, `0` total errors** on `.github/workflows/ci.yml` *(note: `shellcheck` and `pyflakes` not installed in PATH, so those optional rules were skipped)*.
- **Workflow refinements applied during final pre-commit check:**
  - Updated frontend CI test command to `npm --prefix frontend test -- --maxWorkers=1 --testTimeout=15000` (eliminates parallel `jsdom` CPU-contention timeouts observed on the local workstation and keeps 2-vCPU GitHub-hosted runners reliable).
  - Added `pg_available_extensions` check verifying `btree_gist` and `pg_trgm` are present and trusted before Flyway runs.
- **Backend (`mvn -f backend/pom.xml -o -B verify`):** `BUILD SUCCESS` — **`68/68` passed, `0` failed, `0` errors, `0` skipped** (`1:01 min`).
- **Frontend (`npm --prefix frontend test -- --maxWorkers=1 --testTimeout=15000`):** **`17/17` files, `200/200` passed** (`71.17s`).
- **Frontend production build (`npm --prefix frontend run build`):** **Passed** (`4.11s`; entry `387.18 kB` / `120.49 kB` gzip; lazy `AssistantPage` `43.18 kB` / `12.18 kB` gzip).
- **GitHub-hosted CI execution (Run 1 — commit `097ed91`):**
  - Frontend CI: **PASSED**.
  - Backend CI: **FAILED** at `Configure and start PostgreSQL 17 on port 5433` — `Error: specified cluster '17 main' does not exist` / `sed: can't read /etc/postgresql/17/main/postgresql.conf` (backend tests did not execute).
  - Deprecation warning reported: Node.js 20-based GitHub Actions (`actions/setup-java@v4`).
- **CI Fix Applied (uncommitted on `feature/testing-security-deployment`):**
  - Replaced direct `sed` edit assumption with conditional `pg_lsclusters` detection, explicit `sudo pg_createcluster 17 main --port=5433` when missing, `sudo pg_conftool 17 main set port 5433` when existing on another port, safe startup with cluster/log diagnostics on failure, `pg_isready` readiness check, and server version/port verification.
  - Upgraded deprecated Node.js 20 GitHub Actions to verified official latest majors: `actions/checkout@v7` (`v7.0.1`), `actions/setup-java@v6` (`v6.3.0`), `actions/setup-node@v7` (`v7.2.0`), and `actions/upload-artifact@v7` (`v7.0.2`). Java 21 and app Node.js 22 unchanged.
  - Re-validated with `actionlint v1.7.12`: **`0` parse errors, `0` total errors**.
- **GitHub-hosted CI execution (Run 2 — commit `a95d6c2`):**
  - Frontend CI: **PASSED**.
  - PostgreSQL 17 installation, cluster `17 main` initialization on port `5433` (`17.12`), restricted role, and isolated `servicehub_test` DB creation: **PASSED** (`servicehub_test|5433|17.12`).
  - Extension diagnostic query: **FAILED** — `ERROR: column "trusted" does not exist` (selected `trusted` from `pg_available_extensions` instead of `pg_available_extension_versions`). Backend Maven tests did not execute.
- **SQL Diagnostic Fix Applied (uncommitted on `feature/testing-security-deployment`):**
  - Joined `pg_available_extensions e` with `pg_available_extension_versions v ON v.name = e.name AND v.version = e.default_version` to read `v.trusted` for the default version of `btree_gist` and `pg_trgm` (with `-v ON_ERROR_STOP=1`).
  - Executed read-only against local native PostgreSQL `17.12` (`localhost:5433/servicehub_test` as restricted role `servicehub_test`): returned `btree_gist|1.7|t` and `pg_trgm|1.6|t`.
  - Re-validated with `actionlint v1.7.12`: **`0` parse errors, `0` total errors**.
- **Third GitHub-hosted CI execution:** **PENDING** — will execute after manual commit & push.
- **Reserved for Phase 10.4.2:** Cloud provider selection/deployment, HTTPS reverse-proxy CSP, production DB backups, live Linux `SIGTERM` drain check, prod benchmark without DEBUG logging, and deferred live Gemini API verification.

## Remaining Tasks & Backlog

### Post-Phase 9 Follow-Up
- **Live Gemini API smoke test:** Run the synthetic verification procedure in [docs/ai-booking-agent.md](docs/ai-booking-agent.md#verification-and-live-smoke-test) against `servicehub_test` with an unbilled Gemini API key.
- **Browser / visual QA:** Run desktop/mobile responsive checks (`320`–`1920px`), keyboard flow, and real Sinhala font rendering check in a live browser.

### Known Issues & Deferred Backlog
- **Backend dependency advisories (documented in [docs/frontend-testing-and-quality-assurance.md](docs/frontend-testing-and-quality-assurance.md#dependency-and-security-review)):** `tomcat-embed-core` `11.0.27` (patched `11.0.29`), `spring-boot-security` `4.1.2` (patched `4.1.3`), `spring-security-web` `7.1.2` (patched `7.1.3`). Review and upgrade before public deployment.
- **Frontend dev-only advisory:** `jsdom` `26.1.0` / `parse5` `7.3.0` (zero production findings).
- **Planned backend modules (from `docs/architecture.md` & `docs/ratings-and-reviews.md`):**
  - `notification` (in-app + email adapter via `AFTER_COMMIT` events)
  - `search` (future semantic/hybrid search)
  - Provider replies on customer reviews
- **Minor existing documentation drift:**
  - `docs/architecture.md` line 31 contains a mojibake dash (`ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â`).
- **Reserved for Phase 10.2 (Security & Deployment Readiness):**
  - Backend dependency advisories (`tomcat-embed-core` `11.0.27` → `11.0.29`, `spring-boot-security` `4.1.2` → `4.1.3`, `spring-security-web` `7.1.2` → `7.1.3`).
  - Frontend dev-only `jsdom`/`parse5` advisory.
  - Production deployment configuration (`prod` profile), CI/CD workflow, and live Gemini API verification gate before enabling `AI_ENABLED=true`.
- **Ops & release readiness:** CI/CD workflow, production deployment configuration (`prod` profile), live Gemini smoke test, and physical mobile / Safari / screen-reader QA.
