# ServiceHub

ServiceHub is a full-stack smart service booking platform designed to help customers discover services and schedule appointments with providers. The project includes the Serviva React client, native PostgreSQL backend foundation, authentication and authorization, provider profiles, service categories, public service discovery, provider availability and appointment booking.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, JavaScript, Vite, Tailwind CSS, React Router |
| Backend | Java 21, Spring Boot, Maven, Spring Web MVC, Spring Security, Bean Validation |
| Persistence | Spring Data JPA, PostgreSQL 17, Flyway |

## Local development

Use Node.js 20.19+ or 22.12+, npm, JDK 21, and Maven 3.9+. Set `JAVA_HOME` to JDK 21 and confirm that `mvn -version` reports Java 21.

### Configure PostgreSQL

Install PostgreSQL 17 locally and start its service on port 5433.
Connect with psql as the PostgreSQL administrator:

```powershell
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -h localhost -p 5433 -U postgres -d postgres
```

For a fresh installation, run the following SQL and psql commands. Enter unique passwords interactively when prompted.

```sql
CREATE ROLE servicehub_dev LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
\password servicehub_dev
CREATE ROLE servicehub_test LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
\password servicehub_test
CREATE DATABASE servicehub OWNER servicehub_dev;
CREATE DATABASE servicehub_test OWNER servicehub_test;
REVOKE CONNECT ON DATABASE servicehub FROM PUBLIC;
REVOKE CONNECT ON DATABASE servicehub_test FROM PUBLIC;
```

The dedicated roles own their respective databases so Flyway can create schema objects and install the trusted baseline extensions. For existing databases, inspect ownership and privileges before modifying them.

Set environment variables in the PowerShell session that runs Maven. Passwords are prompted without echoing them.

```powershell
$env:DB_USERNAME = 'servicehub_dev'
$env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Development DB password' -AsSecureString)).Password
$env:TEST_DB_USERNAME = 'servicehub_test'
$env:TEST_DB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Test DB password' -AsSecureString)).Password
```

See [.env.example](.env.example) for optional configuration. Spring Boot and Maven require the variables in their process environment.

If the application credentials are already saved in the ignored root `.env`, load them into the current PowerShell session from the repository root:

```powershell
Get-Content -LiteralPath .env | ForEach-Object {
    if ($_ -match '^\s*(DB_USERNAME|DB_PASSWORD|TEST_DB_USERNAME|TEST_DB_PASSWORD|JWT_SIGNING_KEY)=(.*)$') {
        [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], 'Process')
    }
}
```

### Configure authentication

The database-backed profiles require `JWT_SIGNING_KEY`, a Base64-encoded secret of at least 32 random bytes. Generate a new development key in PowerShell if you have not already configured one:

```powershell
$keyBytes = New-Object byte[] 32
$keyGenerator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try {
    $keyGenerator.GetBytes($keyBytes)
    $env:JWT_SIGNING_KEY = [Convert]::ToBase64String($keyBytes)
} finally {
    $keyGenerator.Dispose()
}
```

Keep the key in the ignored local environment or an appropriate production secret store. Use distinct keys for each environment. Integration tests generate an independent temporary key automatically.

### Start the API

From the repository root in one terminal:

```sh
cd backend
mvn spring-boot:run -Dspring-boot.run.profiles=dev
```

The API listens on port 8080. The dev profile connects to servicehub, applies Flyway migrations and validates the schema. The default local profile remains available for database-free smoke tests. Spring Security allows anonymous GET requests to the health and API documentation endpoints.

```sh
curl http://localhost:8080/api/health
```

On Windows PowerShell, use `curl.exe`. The expected response is HTTP 200 with `{"status":"UP"}`.

### Start the frontend

From the repository root in a second terminal:

```sh
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. Vite proxies requests under `/api` to the local backend, so `http://localhost:5173/api/health` also works with both servers running.

The frontend uses React Router with nested public and dashboard layouts. The customer workspace supports appointment management and the AI booking assistant. The provider workspace supports onboarding, service management, scheduling and appointment actions. The administrator workspace manages account access, provider catalog restrictions and categories, and monitors services, appointments and platform activity. Each workspace requires a verified session and matching role. See the [customer workspace](docs/customer-dashboard.md), [booking assistant](docs/ai-booking-agent.md), [provider workspace](docs/provider-dashboard.md) and [administrator workspace](docs/admin-dashboard.md).

The Serviva light-theme design system uses semantic Tailwind tokens, locally bundled Inter, Lucide icons and reusable UI components. Open `http://localhost:5173/design-system` during frontend development to preview the components. The showcase is excluded from production routing. See [design-system documentation](docs/design-system.md) for usage and accessibility conventions.

Public routes share a sticky responsive header and footer, with guest login and registration links and a keyboard-accessible mobile navigation disclosure. Short pages keep the footer at the bottom of the viewport. Dashboard layouts retain their existing preview structure.

The Serviva home page includes a hero search, the seven seeded service categories, an explanation of the booking journey and a provider registration call to action. URL parameters connect the home page to live discovery. Customers can select an appointment, review it, submit it and view its result. See [landing page architecture and assets](docs/landing-page.md) for query contracts and image provenance.

The frontend API base URL defaults to `/api`. Set `VITE_API_BASE_URL` in `frontend/.env.local` only if a different public API base URL is required. See [frontend/.env.example](frontend/.env.example). Vite exposes this value to the browser, so never put credentials or signing secrets in `VITE_` variables. Keep `/api` for same-origin deployments and the existing development proxy.

Production static hosting must serve `index.html` for frontend navigation and reloads, while forwarding API paths to the backend. See [Frontend architecture](docs/architecture.md#frontend-architecture-and-routing) for the route structure and import conventions.

Swagger UI is available at http://localhost:8080/swagger-ui.html and Actuator health at http://localhost:8080/actuator/health. The dev profile supports HTTP on localhost. Use the prod profile with HTTPS and an explicit database URL and allowed CORS origins when deploying.

### Authentication API

Public registration supports CUSTOMER and PROVIDER roles. Login returns a 15-minute bearer access token and an HttpOnly rotating refresh cookie. Use the CSRF endpoint before authentication POST requests. See [Authentication API and administrator provisioning](docs/authentication.md) for endpoint contracts, examples, cookie behavior and operational procedures.

### Provider and service management

Providers can maintain their profile and manage their services. Administrators manage categories, and public clients can browse active services and provider profiles with PostgreSQL search, filters, sorting and pagination. See [Service management API](docs/service-management.md) for endpoints, validation, authorization and category seeding.

The frontend discovery page uses public category and service endpoints, shareable URL filters and server-side pagination. See [service discovery](docs/service-discovery.md). Public service details and provider profiles use the corresponding public DTOs and link to provider-filtered discovery. See [service details and provider profiles](docs/service-details-and-provider-profiles.md).

### Availability and bookings

Providers configure weekly working periods, time zones and unavailability. Customers discover available appointment slots, create, cancel and reschedule bookings; providers manage confirmations, rejections, cancellations and completion. PostgreSQL exclusion constraints prevent overlapping active appointments. See [Booking engine](docs/booking-engine.md) for contracts, lifecycle and concurrency details. The frontend service details page now includes a public read-only appointment calendar. See [appointment availability](docs/appointment-availability.md). Customers can review and submit appointment requests with idempotency and recover verified booking results. See [appointment booking flow](docs/appointment-booking-flow.md).

### Development progress

- Phase 1 database and backend foundation complete (commit e5148a9).
- Phase 2 authentication and authorization API complete and merged (a41d3da).
- Phase 3 provider profiles, service categories, management and discovery API implemented.
- Phase 3.1 frontend migrated to JavaScript and JSX, using Vite for production builds.
- Phase 4 availability and booking engine implemented.
- Phase 5.1 frontend architecture, public and dashboard routing, and placeholder error pages implemented.
- Phase 5.2 Serviva design system, reusable UI components and development-only showcase implemented.
- Phase 5.3 responsive public navigation and shared website footer implemented.
- Phase 5.4 Serviva landing page, category presentation and search navigation implemented.
- Phase 5.5 frontend API client, session restoration and role-based route guards implemented.
- Phase 5.6 responsive login and registration pages, validation and role-based navigation implemented.
- Phase 5.7 public service discovery, server-side search, filters, sorting and pagination implemented.
- Phase 5.8 public service details and provider profiles, bounded provider service previews and booking preparation implemented.
- Phase 5.9 public appointment availability calendar, provider-timezone slot selection and refresh implemented.
- Phase 5.10 customer appointment review, authorized booking submission, idempotent recovery and owner-scoped booking result implemented.
- Phase 5.11 responsive and accessibility improvements, route-level code splitting and browser quality audit. See [frontend quality and accessibility](docs/frontend-quality-and-accessibility.md).
- Phase 5.12 covers frontend and backend regression verification, integrated booking and security checks, and targeted development dependency patches. See [testing and quality assurance](docs/frontend-testing-and-quality-assurance.md).
- Phase 6.1 adds the customer dashboard, including appointment details, cancellation and rescheduling. See [customer dashboard](docs/customer-dashboard.md).
- Phase 6.2 adds the provider dashboard, including business profile, service, availability and appointment management. See [provider dashboard](docs/provider-dashboard.md).
- Phase 7 adds administrator account controls, provider restrictions, category management, monitoring, analytics and administrative auditing. See [administrator dashboard](docs/admin-dashboard.md).
- Phase 8 adds verified customer reviews, public rating summaries and discovery filters, provider feedback, and administrator moderation. See [ratings and reviews](docs/ratings-and-reviews.md).
- Phase 9.1 adds the customer-only booking assistant backend, with Spring AI, Gemini and explicit appointment confirmation. See [booking assistant setup](docs/ai-booking-agent.md).
- Phase 9.2 adds the customer-only `/customer/assistant` React chat interface in JavaScript/JSX with conversation management, structured tool cards, English and Sinhala support, privacy notices, safe retries, and explicit appointment confirmation dialogs. See [booking assistant](docs/ai-booking-agent.md#frontend-chat-interface-phase-92).
- Phase 9.3 adds AI dismissal/reschedule/duplicate-confirm regression tests, live HTTP smoke verification against `servicehub_test` (`AI_ENABLED=false`), and documents remaining external verification gates (live Gemini API key and Chrome remote debugging). See [Phase 9.3 verification snapshot](docs/ai-booking-agent.md#phase-93-verification-snapshot-2026-12-24).
- Phase 10.1–10.3 completes full multi-role system testing, upgrades to Spring Boot 4.1.4 with hardened production security headers and config, and adds graceful shutdown, HikariCP bounds, and HTTP gzip compression.
- Phase 10.4.1 adds the native PostgreSQL 17 GitHub Actions CI workflow (`.github/workflows/ci.yml`) and platform-independent deployment guide. See [deployment preparation](docs/deployment.md).

### Verify builds

From the repository root:

```sh
npm --prefix frontend test
npm --prefix frontend run build
mvn -f backend/pom.xml verify
```

Backend verification includes native PostgreSQL integration tests against servicehub_test. A missing database or invalid credentials causes test failure. Flyway applies migrations automatically. Build artifacts are generated in `frontend/dist/` and `backend/target/`.

## Repository layout

- `frontend/` contains the React client.
- `backend/` contains the Spring Boot API.
- [`docs/`](docs/) is reserved for architecture and database documentation.
