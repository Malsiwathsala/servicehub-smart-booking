package com.servicehub.api.availability;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.sql.Timestamp;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
@Profile("!local")
class AvailabilityStore {
    record Period(DayOfWeek day, int start, int end) {
        AvailabilityDtos.WorkingPeriod view() {
            return new AvailabilityDtos.WorkingPeriod(day, format(start), format(end));
        }
        private static String format(int minute) {
            return String.format(java.util.Locale.ROOT, "%02d:%02d", minute / 60, minute % 60);
        }
    }
    record Schedule(ZoneId zone, List<Period> periods) {
        AvailabilityDtos.Schedule view() {
            return new AvailabilityDtos.Schedule(zone.getId(), periods.stream().map(Period::view).toList());
        }
    }

    private final JdbcTemplate jdbc;

    AvailabilityStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    Schedule schedule(UUID provider) {
        String zone = jdbc.query("SELECT time_zone FROM provider_availability_settings WHERE provider_id=?",
                (rs, row) -> rs.getString(1), provider).stream().findFirst().orElse("Asia/Colombo");
        List<Period> periods = jdbc.query("""
                SELECT day_of_week,start_minute,end_minute FROM provider_working_hours
                WHERE provider_id=? ORDER BY day_of_week,start_minute
                """, (rs, row) -> new Period(DayOfWeek.of(rs.getInt(1)), rs.getInt(2), rs.getInt(3)), provider);
        return new Schedule(ZoneId.of(zone), periods);
    }

    void replace(UUID provider, Schedule schedule, Instant now) {
        jdbc.update("""
                INSERT INTO provider_availability_settings(provider_id,time_zone,updated_at) VALUES (?,?,?)
                ON CONFLICT(provider_id) DO UPDATE SET time_zone=EXCLUDED.time_zone,updated_at=EXCLUDED.updated_at
                """, provider, schedule.zone().getId(), Timestamp.from(now));
        jdbc.update("DELETE FROM provider_working_hours WHERE provider_id=?", provider);
        for (Period period : schedule.periods()) {
            jdbc.update("INSERT INTO provider_working_hours(id,provider_id,day_of_week,start_minute,end_minute) VALUES (?,?,?,?,?)",
                    UUID.randomUUID(), provider, period.day().getValue(), period.start(), period.end());
        }
    }

    List<AvailabilityDtos.ExceptionView> overlapping(UUID provider, Instant from, Instant to) {
        return jdbc.query("""
                SELECT * FROM provider_availability_exceptions WHERE provider_id=? AND starts_at<? AND ends_at>?
                ORDER BY starts_at,id
                """, AvailabilityStore::exception, provider, Timestamp.from(to), Timestamp.from(from));
    }

    PageImpl<AvailabilityDtos.ExceptionView> exceptions(UUID provider, Instant from, Instant to, PageRequest page) {
        var where = new StringBuilder(" FROM provider_availability_exceptions WHERE provider_id=?");
        var args = new java.util.ArrayList<Object>();
        args.add(provider);
        if (from != null) {
            where.append(" AND ends_at>?");
            args.add(Timestamp.from(from));
        }
        if (to != null) {
            where.append(" AND starts_at<?");
            args.add(Timestamp.from(to));
        }
        long total = jdbc.queryForObject("SELECT count(*)" + where, Long.class, args.toArray());
        args.add(page.getPageSize());
        args.add(page.getOffset());
        var items = jdbc.query("SELECT *" + where + " ORDER BY starts_at,id LIMIT ? OFFSET ?",
                AvailabilityStore::exception, args.toArray());
        return new PageImpl<>(items, page, total);
    }

    AvailabilityDtos.ExceptionView find(UUID provider, UUID id) {
        return jdbc.query("SELECT * FROM provider_availability_exceptions WHERE provider_id=? AND id=?",
                AvailabilityStore::exception, provider, id).stream().findFirst().orElseThrow(AvailabilityManagement::missing);
    }

    void insert(UUID provider, UUID id, AvailabilityDtos.ExceptionRequest request, Instant now) {
        jdbc.update("""
                INSERT INTO provider_availability_exceptions(id,provider_id,starts_at,ends_at,reason,created_at,updated_at)
                VALUES (?,?,?,?,?,?,?)
                """, id, provider, Timestamp.from(request.startsAt()), Timestamp.from(request.endsAt()), clean(request.reason()),
                Timestamp.from(now), Timestamp.from(now));
    }

    void update(UUID provider, UUID id, AvailabilityDtos.ExceptionRequest request, Instant now) {
        jdbc.update("""
                UPDATE provider_availability_exceptions SET starts_at=?,ends_at=?,reason=?,updated_at=?
                WHERE provider_id=? AND id=?
                """, Timestamp.from(request.startsAt()), Timestamp.from(request.endsAt()), clean(request.reason()),
                Timestamp.from(now), provider, id);
    }

    void delete(UUID provider, UUID id) {
        if (jdbc.update("DELETE FROM provider_availability_exceptions WHERE provider_id=? AND id=?", provider, id) == 0) {
            throw AvailabilityManagement.missing();
        }
    }

    private static String clean(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private static AvailabilityDtos.ExceptionView exception(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        return new AvailabilityDtos.ExceptionView(rs.getObject("id", UUID.class), rs.getTimestamp("starts_at").toInstant(),
                rs.getTimestamp("ends_at").toInstant(), rs.getString("reason"), rs.getTimestamp("created_at").toInstant(),
                rs.getTimestamp("updated_at").toInstant());
    }
}
