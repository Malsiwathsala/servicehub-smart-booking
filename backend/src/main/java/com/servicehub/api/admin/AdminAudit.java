package com.servicehub.api.admin;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
public class AdminAudit {
    private final JdbcTemplate jdbc;
    private final Clock clock;

    AdminAudit(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(UUID actor, String action, String resource, UUID target, String before, String after, String reason) {
        jdbc.update("""
                INSERT INTO admin_audit_events(actor_id,action,target_type,target_id,before_status,after_status,reason,occurred_at)
                VALUES (?,?,?,?,?,?,?,?)
                """, actor, action, resource, target, before, after, reason, Timestamp.from(clock.instant()));
    }
}
