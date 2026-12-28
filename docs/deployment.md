# Deployment Preparation & Production Strategy

This guide defines a **platform-independent** deployment strategy for Serviva without selecting or provisioning a cloud provider. Actual cloud deployment belongs to Phase 10.4.2.

## 1. Required Build Artifacts (from CI)

| Artifact | Source Path | CI Artifact Name | Notes |
| --- | --- | --- | --- |
| Backend API | `backend/target/servicehub-api-0.1.0-SNAPSHOT.jar` | `backend-jar` | Executable Spring Boot 4.1.4 JAR (Java 21) |
| Frontend SPA | `frontend/dist/` | `frontend-dist` | Static HTML/CSS/JS bundle (no secrets embedded) |

## 2. Production Environment Variables (Backend)

All production secrets must be injected via the hosting platform's secret manager — never committed to Git or placed in `VITE_*` variables.

| Variable | Required | Default / Notes |
| --- | --- | --- |
| `SPRING_PROFILES_ACTIVE` | Yes | Must be `prod` |
| `DB_URL` | Yes | e.g., `jdbc:postgresql://<host>:<port>/<db>?sslmode=require` |
| `DB_USERNAME` | Yes | Dedicated non-superuser DB owner role |
| `DB_PASSWORD` | Yes | Strong secret from secret store |
| `JWT_SIGNING_KEY` | Yes | Base64-encoded secret, minimum 32 random bytes |
| `CORS_ALLOWED_ORIGINS` | Yes | Exact HTTPS origin(s), no wildcards |
| `AI_ENABLED` | Optional | Keep `false` until live Gemini verification succeeds |
| `GEMINI_API_KEY` | Only when `AI_ENABLED=true` | Backend-only; never expose to frontend |
| `GEMINI_MODEL` | Optional | `gemini-3.1-flash-lite` |

## 3. PostgreSQL & Flyway Requirements

- **Version:** PostgreSQL 17 with trusted extensions `btree_gist` and `pg_trgm` available.
- **Migrations:** Applied automatically at startup by Flyway (`spring.flyway.validate-on-migrate=true`, `spring.jpa.hibernate.ddl-auto=validate`). Never modify previously applied migrations `V1`–`V8`.
- **Backups:** Configure automated daily snapshots/PITR and verify restore procedures before launch.

## 4. HTTPS, Reverse Proxy & Security Headers

- Terminate **TLS (HTTPS)** at the reverse proxy / load balancer and forward standard `X-Forwarded-*` headers (`server.forward-headers-strategy=framework` is enabled in `prod`).
- Serve `frontend/dist/` with SPA fallback (`index.html` for non-file routes) and proxy `/api/**` to the backend on the **same origin** so `SameSite=Lax`, `Secure`, `HttpOnly`, `__Host-`-prefixed cookies work seamlessly.
- Configure **Content Security Policy (CSP)** headers on the reverse proxy serving static frontend assets (e.g., `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'`).
- Enforce request body size limits at the proxy (e.g., `client_max_body_size 2m`).
- Backend already sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`, and `Strict-Transport-Security: max-age=31536000 ; includeSubDomains`.

## 5. Frontend Build Configuration

- Keep `VITE_API_BASE_URL=/api` for same-origin reverse-proxy deployments (default in `frontend/src/lib/config.js`).
- Never place credentials, signing keys, or `GEMINI_API_KEY` in `VITE_*` variables.

## 6. Health, Verification & Rollback

- **Probes:**
  - Liveness: `GET /actuator/health/liveness`
  - Readiness: `GET /actuator/health/readiness`
  - Public smoke check: `GET /api/health` → `{"status":"UP"}`
- **Post-deploy verification:**
  1. Confirm `/api/health` and `/actuator/health/readiness` return HTTP `200`.
  2. Confirm `/v3/api-docs` and `/swagger-ui.html` return HTTP `404` in `prod`.
  3. Confirm HTTPS response includes `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Content-Encoding: gzip` on eligible JSON responses.
  4. Verify login/refresh/logout cookies carry `Secure; HttpOnly; SameSite=Lax; __Host-`.
  5. Verify `GET /api/customer/ai/status` reports `available: false` while `AI_ENABLED=false`.
- **Rollback:** Retain the previous `backend-jar` and `frontend-dist` artifacts. Revert to the prior release if readiness or smoke checks fail. Keep Flyway migrations backward-compatible across releases so rollbacks do not break the schema.

## 7. Security Scanning Policy

- **Frontend:** CI fails on any production vulnerability reported by `npm --prefix frontend audit --omit=dev`. Dev-only findings (currently deferred `jsdom`/`parse5` `GHSA-wp8c-jm64-5g84`) are uploaded as `frontend-audit-report` without running `npm audit fix --force`.
- **Backend:** Dependency versions are managed via Spring Boot `4.1.4` BOM (upgraded in Phase 10.2 to resolve `GHSA-hjgg-fgrg-v37h`, `GHSA-qrf8-rpgm-gx6r`, and `GHSA-jvvm-h938-83p5`). Automated CVE scanning in CI (e.g., OWASP Dependency-Check with an NVD API key or Trivy) is recommended as a follow-up once scanner credentials/policy are approved.

## 8. Outstanding Production-Readiness Requirements

- [ ] Live Gemini Developer API smoke test against `servicehub_test` (keep `AI_ENABLED=false` until verified).
- [ ] Live Linux `SIGTERM` graceful-shutdown verification with an in-flight request.
- [ ] Production performance benchmark without HikariCP `DEBUG` logging.
- [ ] HTTPS reverse-proxy setup and CSP header for served SPA assets.
- [ ] Production PostgreSQL automated backups and restore drill.
- [ ] Major `jsdom@31` upgrade evaluation for deferred dev-only `parse5` advisory (`GHSA-wp8c-jm64-5g84`).
- [ ] Backend automated CVE scanner decision (NVD API key / Trivy / GitHub Dependabot).

## 9. Viewing GitHub Actions Results

After manually pushing `feature/testing-security-deployment` to GitHub:
1. Open the repository on GitHub and click the **Actions** tab.
2. Select **Serviva CI** and open the latest run for your branch or pull request.
3. Verify both **Backend Verify (Java 21 + PostgreSQL 17)** and **Frontend Verify (Node 22 + Vitest + Vite)** jobs succeed.
4. Download `backend-jar`, `frontend-dist`, `backend-test-reports`, or `frontend-audit-report` from the run summary **Artifacts** section as needed.
