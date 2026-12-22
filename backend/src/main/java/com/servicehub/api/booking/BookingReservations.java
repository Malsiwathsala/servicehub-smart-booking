package com.servicehub.api.booking;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
public class BookingReservations {
    public record Reservation(UUID id, Instant start, Instant end) {}

    private final JdbcTemplate jdbc;

    BookingReservations(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<Reservation> active(UUID provider, Instant from, Instant to, Instant now) {
        String query = """
                SELECT id,starts_at,ends_at FROM bookings
                WHERE provider_id=? AND ends_at>? AND
                    (status='CONFIRMED' OR (status='PENDING' AND pending_expires_at>?))
                """;
        if (to == null) {
            return jdbc.query(query, BookingReservations::map, provider, Timestamp.from(from), Timestamp.from(now));
        }
        return jdbc.query(query + " AND starts_at<?", BookingReservations::map,
                provider, Timestamp.from(from), Timestamp.from(now), Timestamp.from(to));
    }

    // Caller owns the provider row lock. The status change and event are one SQL statement.
    @Transactional(propagation = Propagation.MANDATORY)
    public void expire(UUID provider, Instant now) {
        jdbc.update("""
                WITH expired AS (
                    UPDATE bookings SET status='CANCELLED', pending_expires_at=NULL,
                        reason='Pending request expired', updated_at=?
                    WHERE provider_id=? AND status='PENDING' AND pending_expires_at<=?
                    RETURNING *
                )
                INSERT INTO booking_events(booking_id,event_type,actor_role,previous_status,new_status,
                    starts_at,ends_at,service_name,price,currency,duration_minutes,delivery_mode,reason,occurred_at)
                SELECT id,'EXPIRED','SYSTEM','PENDING','CANCELLED',starts_at,ends_at,service_name,price,
                    currency,duration_minutes,delivery_mode,reason,updated_at FROM expired
                """, Timestamp.from(now), provider, Timestamp.from(now));
    }

    List<UUID> dueProviders(Instant now) {
        return jdbc.query("""
                SELECT DISTINCT provider_id FROM bookings WHERE status='PENDING' AND pending_expires_at<=?
                ORDER BY provider_id
                """, (rs, row) -> rs.getObject(1, UUID.class), Timestamp.from(now));
    }

    private static Reservation map(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        return new Reservation(rs.getObject("id", UUID.class), rs.getTimestamp("starts_at").toInstant(),
                rs.getTimestamp("ends_at").toInstant());
    }
}
