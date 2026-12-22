# ServiceHub

ServiceHub is a full-stack smart service booking platform designed to help customers discover services and schedule appointments with providers. Phase 1 establishes the React client, Spring Boot API, and local development workflow.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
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
    if ($_ -match '^\s*(DB_USERNAME|DB_PASSWORD|TEST_DB_USERNAME|TEST_DB_PASSWORD)=(.*)$') {
        [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], 'Process')
    }
}
```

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

Swagger UI is available at http://localhost:8080/swagger-ui.html and Actuator health at http://localhost:8080/actuator/health.

### Verify builds

From the repository root:

```sh
npm --prefix frontend run build
mvn -f backend/pom.xml verify
```

Backend verification includes native PostgreSQL integration tests against servicehub_test. A missing database or invalid credentials causes test failure. Flyway applies migrations automatically. Build artifacts are generated in `frontend/dist/` and `backend/target/`.

## Repository layout

- `frontend/` contains the React client.
- `backend/` contains the Spring Boot API.
- [`docs/`](docs/) is reserved for architecture and database documentation.
