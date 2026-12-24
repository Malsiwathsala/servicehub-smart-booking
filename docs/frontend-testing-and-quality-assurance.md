# Frontend testing and quality assurance

Phase 5.12 verifies the existing catalog, authentication, availability and appointment booking journeys. Customer, provider and administrator dashboards remain protected placeholders. The milestone started on `feature/frontend-ui` at `a39009c`, with `c9b893f` in its history and a clean working tree.

## Test environment and commands

Use JDK 21 and the project's supported Node version. Keep credentials in process environment variables and load them using the ignored local environment procedure in the [README](../README.md). For Maven and live QA, use the dedicated `servicehub_test` role and database on PostgreSQL 17 port 5433. If multiple PostgreSQL installations are present, confirm the server identity with the same credentials used for the run.

```powershell
$env:TEST_DB_PORT = '5433'
$env:PGPASSWORD = $env:TEST_DB_PASSWORD
try {
    & 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -w -h localhost -p 5433 `
        -U $env:TEST_DB_USERNAME -d servicehub_test -Atc `
        "select current_database(), inet_server_port(), current_setting('server_version_num')"
    if ($LASTEXITCODE -ne 0) { throw 'Test database connection failed' }
} finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}
```

Expect `servicehub_test|5433|17xxxx`. Stop if the database name, port or major version differs. The development database and its records are outside the test environment. Keep the PostgreSQL ports and Flyway migrations intact.

From the repository root, with Maven configured for Java 21:

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
mvn -f backend/pom.xml clean verify
```

For live browser verification, start the resulting `backend/target/servicehub-api-0.1.0-SNAPSHOT.jar` with the `dev` profile, `DB_URL=jdbc:postgresql://localhost:5433/servicehub_test`, `DB_USERNAME` and `DB_PASSWORD` set from the test role, and a temporary signing key. Set `CORS_ALLOWED_ORIGINS` to `http://localhost:5173,http://localhost:4173` for these two local QA processes. Run `npm.cmd --prefix frontend run dev -- --host localhost` and `npm.cmd --prefix frontend run preview -- --host localhost --port 4173 --strictPort` in separate terminals. Check `/api/health` through each proxy. The preview serves the production build. The design-system route is development-only.

Create disposable customers, providers and services through the existing API. Use the documented administrator provisioning procedure only for a freshly created QA account. Record fixture identities and clean up only their associated booking events, bookings, provider records, services and user/session records. Verify zero remaining generated fixtures before finishing. Stop the QA servers when done.

## Coverage and baseline

The starting frontend suite passed 135 tests and the production build. It used React 19.3.1, React Router 7.18.8, Vite 8.1.3, Tailwind 3.4.19, Vitest 4.1.12 and axe-core 4.14.1. The backend uses Java 21, Spring Boot 4.1.2, Maven, Spring Security, JPA, native PostgreSQL and Flyway. The clean Maven build ran 47 tests with zero failures, errors or skips against PostgreSQL 17.12. The suite covers authentication (including refresh rotation, replay, cookies, CSRF, CORS and throttling), catalog visibility and ownership, availability and time zones, booking lifecycle and concurrent requests, idempotency, migrations, error handling and health. Review the Surefire summaries in `backend/target/surefire-reports` for exact test names and counts.

Frontend tests cover URL-backed search and pagination, asynchronous resource states, role gates and redirects, authentication request ordering, calendar keyboard navigation, booking revalidation, account-bound replay and accessible forms. The new regression simulates a committed request with the wrong customer identity in the success response. The UI must preserve the attempt, avoid showing an unverified result, and recover using the same key and payload without adding a second record. No production application logic was needed for this regression.

For the relevant API and storage contracts, see [authentication](authentication.md), [service management](service-management.md), [availability](appointment-availability.md), and [booking review and recovery](appointment-booking-flow.md).

## Dependency and security review

Audit both dependency trees with `npm.cmd --prefix frontend audit --json` and `npm.cmd --prefix frontend audit --omit=dev --json`. The baseline identified four affected development packages, including jsdom's transitive finding, and zero production findings. Vite and PostCSS were updated to same-release-line patched versions. npm regenerated the lockfile and clean installation verified it.

| Dependency path | Baseline finding and project exposure | Disposition |
| --- | --- | --- |
| `frontend → vite` and deduplicated plugin/test references | Vite 8.1.3, critical aggregate severity. The advisories affect the development server and editor helpers. [Critical advisory](https://github.com/advisories/GHSA-p4f5-76q4-ffq7) | Patched to 8.1.7. Keep QA servers on loopback. |
| `frontend → postcss`, shared by Tailwind, Autoprefixer and Vite | PostCSS 8.5.16, high aggregate severity. Affects source-map processing during CSS tooling. [High advisory](https://github.com/advisories/GHSA-r28c-9q8g-f849) · [Related advisory](https://github.com/advisories/GHSA-fxqj-rqcc-2cmp) | Patched to 8.5.23. |
| `frontend → jsdom → parse5` | Direct jsdom 26.1.0 and transitive parse5 7.3.0, high. HTML parsing is exercised by tests. The deployed browser uses its native HTML parser. [Advisory](https://github.com/advisories/GHSA-wp8c-jm64-5g84) | npm proposes a major jsdom upgrade. Keep it separate so changes to the test DOM and supported Node versions can be evaluated independently. |

The Vite baseline also reported [GHSA-698v-4r3x-3vcv](https://github.com/advisories/GHSA-698v-4r3x-3vcv), [GHSA-r825-w8mm-5pxw](https://github.com/advisories/GHSA-r825-w8mm-5pxw), [GHSA-587h-7wmj-h5pm](https://github.com/advisories/GHSA-587h-7wmj-h5pm), [GHSA-9jrq-w75r-8gcw](https://github.com/advisories/GHSA-9jrq-w75r-8gcw) and [GHSA-rq7h-c2jc-7f22](https://github.com/advisories/GHSA-rq7h-c2jc-7f22). These findings are development-only in the current dependency tree.

The final npm audit reported two high package findings in the full tree, both from the jsdom/parse5 chain, and zero production findings. The final frontend run passed **136 tests**, with zero failures or skips. The production entry was 379.96 kB raw and 118.70 kB gzip, approximately unchanged from 380.02 kB and 118.74 kB in the baseline. Route-level lazy loading remains in place.

An OSV batch query identified 103 of the 104 jars packaged with the Spring Boot application from embedded Maven metadata or exact matches in the local Maven cache. The unmatched artifact was `spring-boot-jarmode-tools` 4.1.2. The scan covers those packaged coordinates and does not cover every build or test dependency. Three advisories matched runtime packages:

| Packaged dependency | Finding and patched version | Repository context |
| --- | --- | --- |
| `tomcat-embed-core` 11.0.27 | Critical. Patched in 11.0.29. [GHSA-hjgg-fgrg-v37h](https://github.com/advisories/GHSA-hjgg-fgrg-v37h) | The finding concerns RewriteValve, which was not found in the checked-in configuration. |
| `spring-boot-security` 4.1.2 | Critical. Patched in 4.1.3. [GHSA-qrf8-rpgm-gx6r](https://github.com/advisories/GHSA-qrf8-rpgm-gx6r) | The affected `EndpointRequest` and `PathRequest` matchers were not found in the application configuration. Role rules use explicit route patterns. |
| `spring-security-web` 7.1.2 | Moderate. Patched in 7.1.3. [GHSA-jvvm-h938-83p5](https://github.com/advisories/GHSA-jvvm-h938-83p5) | The affected `ELRequestMatcher` was not found in application code. |

These applicability observations are based on the checked-in code and configuration. Review the eventual deployment configuration and address the version findings in a backend dependency maintenance change before public deployment. This milestone leaves the backend dependencies and production behavior intact.

Access tokens remain in memory and refresh tokens use HttpOnly cookies. Cookie mutations require CSRF protection. Backend role and ownership checks protect API operations regardless of frontend routing. Booking recovery keeps the original account, timestamps and request key. Private address and notes remain out of browser persistence. Keep credentials out of Git and all `VITE_` variables.

## Troubleshooting

- A connection failure on 5433 calls for verifying the PostgreSQL 17 service and the test credentials, especially on systems with PostgreSQL 18 installed alongside it.
- A Maven compilation error about the Java release calls for checking `mvn -version` and selecting JDK 21 in `JAVA_HOME`.
- A locked native dependency during `npm ci` can be held by an existing Vite process. Stop the repository's own frontend process before retrying installation.
- For Vite API failures, confirm the freshly built test API is listening on 8080 and check the proxy's `/api/health`. For authenticated preview requests, verify the explicit local preview origin in `CORS_ALLOWED_ORIGINS`.
- Await the existing login rate-limit window after repeated fixture runs. Leave the throttle and unrelated database rows intact.
- A booking response interruption calls for retrying the original request with the original private field values. Starting a different request while its outcome is uncertain risks losing the original recovery context.

## Browser, accessibility and integration results

Edge passed 213 checks and WebKit passed 201. Both completed the customer, provider and administrator journeys. Firefox completed the first journey with 200 of 201 assertions passing. Its only failing assertion expected the wrong database event type for confirmation. The corrected `STATUS_CHANGED`/`CONFIRMED` assertion passed on the second Firefox run, along with 170 other checks. That rerun reached the provider workspace before the existing login throttle returned HTTP 429 during administrator login. The first run had completed administrator verification. Evidence for Firefox spans both runs.

The browser suites checked the eight requested widths from 320 to 1920 pixels. Axe found zero violations across 31 Edge states and 29 states each in the completed Firefox and WebKit journeys. The suites exercised navigation, skip links, calendar and slot controls, form focus, dialogs and reduced motion. Native Edge browser zoom verified 640 and 320 CSS pixel reflow at 200% and 400% on the landing page, including increased text spacing. Prior broader contrast and zoom measurements are documented in [frontend quality and accessibility](frontend-quality-and-accessibility.md). These checks do not establish WCAG conformance. Actual Safari, physical mobile and screen-reader sessions were unavailable.

The freshly built API accepted a real booking, rejected an overlapping appointment and returned the provider's confirmed status to the customer. The test checked one creation event and one confirmation transition. A withheld success response was recovered in Edge by replaying the exact idempotency key and payload with no duplicate record. Edge also checked CSRF rejection, invalid credentials, duplicate registration, two-tab session restoration with Web Locks, expired authentication, and public unavailability after service deactivation. Mocked frontend tests cover server-error recovery and session expiry during booking. Backend integration tests cover working hours, holidays, breaks, daylight-saving cases and concurrent booking constraints. Fixture cleanup left zero generated accounts, profiles, services or bookings in `servicehub_test`.

Production preview verification covered the live booking review, landing, empty discovery results, sorting, back/forward history, page reload, invalid resource identifiers and development-route exclusion. Development and preview both used the test API. Detailed ignored evidence is under `.cache/phase-5.12/`.

| Production preview, Lighthouse desktop | Performance | Accessibility | LCP | CLS | TBT |
| --- | ---: | ---: | ---: | ---: | ---: |
| Landing | 100 | 100 | 461 ms | 0.0024 | 0 ms |
| Discovery | 100 | 100 | 629 ms | 0.0040 | 0 ms |

These are local lab runs. Discovery used the test catalog and the measurements do not establish field performance.

## Phase 6 readiness

The application is ready for Phase 6 development after the manual milestone commit. Before public deployment, address the backend dependency findings and review exposure in the deployment configuration. Track the remaining jsdom/parse5 upgrade and real assistive-technology and device verification as follow-up work. No Phase 6 functionality is included here.
