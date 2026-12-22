-- Phase 1 baseline extensions for ServiceHub
-- btree_gist: required for PostgreSQL exclusion constraints preventing double bookings (Phase 4)
-- pg_trgm: required for fast fuzzy/keyword search across services (Phase 3)
-- Note: pgvector's `vector` extension is enabled in Phase 8 to keep the MVP schema minimal.

CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
