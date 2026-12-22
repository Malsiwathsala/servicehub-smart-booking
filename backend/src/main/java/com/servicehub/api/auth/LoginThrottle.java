package com.servicehub.api.auth;

import com.servicehub.api.common.error.ApiException;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.sql.Timestamp;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
class LoginThrottle {
    private final JdbcTemplate jdbc;
    private final Clock clock;

    LoginThrottle(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW, noRollbackFor = ApiException.class)
    public void check(String email, String address) {
        Instant now = clock.instant();
        Instant cutoff = now.minus(15, ChronoUnit.MINUTES);
        // Always acquire the address bucket first to avoid lock-order inversions.
        if (increment("ip:" + TokenSecrets.hash(address), now, cutoff) > 30
                || increment("email:" + TokenSecrets.hash(email), now, cutoff) > 5) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "LOGIN_THROTTLED",
                    "Too many login attempts", "Try again after 15 minutes.");
        }
    }

    private int increment(String key, Instant now, Instant cutoff) {
        return jdbc.queryForObject("""
                INSERT INTO login_attempts(bucket_key, window_start, attempts) VALUES (?, ?, 1)
                ON CONFLICT (bucket_key) DO UPDATE SET
                    attempts = CASE WHEN login_attempts.window_start <= ? THEN 1
                                    ELSE LEAST(login_attempts.attempts, 1000) + 1 END,
                    window_start = CASE WHEN login_attempts.window_start <= ? THEN EXCLUDED.window_start
                                        ELSE login_attempts.window_start END
                RETURNING attempts
                """, Integer.class, key, Timestamp.from(now), Timestamp.from(cutoff), Timestamp.from(cutoff));
    }
}
