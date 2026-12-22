package com.servicehub.api.auth;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
@Profile("!local")
class RefreshTokenStore {
    record Family(UUID id, UUID userId, Instant expiresAt, boolean revoked) {}
    private final JdbcTemplate jdbc;

    RefreshTokenStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    void create(UUID family, UUID user, Instant now, Instant expires) {
        jdbc.update("INSERT INTO refresh_token_families(id,user_id,created_at,expires_at) VALUES (?,?,?,?)",
                family, user, Timestamp.from(now), Timestamp.from(expires));
    }

    void insert(String hash, UUID family, Instant now) {
        jdbc.update("INSERT INTO refresh_tokens(token_hash,family_id,created_at) VALUES (?,?,?)",
                hash, family, Timestamp.from(now));
    }

    Optional<Family> lockFamily(String hash) {
        return jdbc.query("""
                SELECT f.id, f.user_id, f.expires_at, f.revoked_at
                FROM refresh_token_families f JOIN refresh_tokens t ON t.family_id = f.id
                WHERE t.token_hash = ? FOR UPDATE OF f
                """, (rs, row) -> new Family(rs.getObject("id", UUID.class),
                rs.getObject("user_id", UUID.class), rs.getTimestamp("expires_at").toInstant(),
                rs.getTimestamp("revoked_at") != null), hash).stream().findFirst();
    }

    boolean consume(String hash, Instant now) {
        return jdbc.update("UPDATE refresh_tokens SET consumed_at=? WHERE token_hash=? AND consumed_at IS NULL",
                Timestamp.from(now), hash) == 1;
    }

    void revoke(UUID family, Instant now) {
        jdbc.update("UPDATE refresh_token_families SET revoked_at=? WHERE id=? AND revoked_at IS NULL",
                Timestamp.from(now), family);
    }

    boolean active(UUID family, UUID user, Instant now) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM refresh_token_families
                    WHERE id=? AND user_id=? AND revoked_at IS NULL AND expires_at>?)
                """, Boolean.class, family, user, Timestamp.from(now)));
    }
}
