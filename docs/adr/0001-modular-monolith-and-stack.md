# ADR-0001: Modular Monolith and Technology Stack

- **Status:** Accepted
- **Date:** 2026-12-21

## Context
ServiceHub is a full-stack smart service booking platform targeting production-quality engineering practices without operational overhead from premature distributed systems.

## Decision
- Use a **modular monolith** in a single Spring Boot 4.1.2 (Java 21) application organized by feature package under `com.servicehub.api`.
- Use the **React 19 + JavaScript (ES6+) and JSX + Vite 8 + Tailwind CSS 3.4** SPA frontend, with React Router 7 for client-side routing (no SSR rewrite). The frontend language was changed to JavaScript in Phase 3.1 on 2026-12-23; routing was established in milestone 5.1.
- Use **PostgreSQL 17** with **Flyway** as the single source of truth (`spring.jpa.hibernate.ddl-auto=validate`).
- Use native PostgreSQL for development and integration tests, with dedicated databases and login roles.

## Consequences
- Single transactional boundary makes double-booking prevention and audit logging straightforward and reliable.
- Install `pgvector` when Phase 8 semantic search is implemented.
- Keeping modules strictly decoupled via facades and events preserves the option to extract a module later if scale warrants it.
