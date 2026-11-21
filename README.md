# ServiceHub

ServiceHub is a full-stack smart service booking platform designed to help customers discover services and schedule appointments with providers. Phase 1 establishes the React client, Spring Boot API, and local development workflow.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Java 21, Spring Boot, Maven, Spring Web MVC, Spring Security, Bean Validation |
| Persistence | Spring Data JPA, PostgreSQL JDBC driver, PostgreSQL |

## Local development

Use Node.js 20.19+ or 22.12+, npm, JDK 21, and Maven 3.9+. Set `JAVA_HOME` to JDK 21 and confirm that `mvn -version` reports Java 21.

### Start the API

From the repository root in one terminal:

```sh
cd backend
mvn spring-boot:run
```

The API listens on port 8080. The default `local` profile disables datasource auto-configuration, so the API can start without PostgreSQL. The health route reports API liveness. Spring Security allows anonymous GET requests to this route and denies other requests.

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

### Verify builds

From the repository root:

```sh
npm --prefix frontend run build
mvn -f backend/pom.xml verify
```

Build artifacts are generated in `frontend/dist/` and `backend/target/`.

## Repository layout

- `frontend/` contains the React client.
- `backend/` contains the Spring Boot API.
- [`docs/`](docs/) is reserved for architecture and database documentation.
