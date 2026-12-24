package com.servicehub.api.admin;

import static com.servicehub.api.admin.AdminDirectory.count;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.DataClassRowMapper;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
class AdminReporting {
    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;

    AdminReporting(NamedParameterJdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    public AdminDtos.Overview overview() {
        var totals = jdbc.queryForMap("""
                WITH people AS (
                    SELECT count(*) users,count(*) FILTER(WHERE role='CUSTOMER') customers,
                        count(*) FILTER(WHERE role='PROVIDER') providers,count(*) FILTER(WHERE status='ACTIVE') active_users
                    FROM users
                ), catalog AS (
                    SELECT count(*) services,count(*) FILTER(WHERE status='ACTIVE') active_services FROM services
                ), appointments AS (
                    SELECT count(*) bookings,count(*) FILTER(WHERE status='PENDING') pending,
                        count(*) FILTER(WHERE status='CONFIRMED') confirmed,count(*) FILTER(WHERE status='COMPLETED') completed,
                        count(*) FILTER(WHERE status='CANCELLED') cancelled FROM bookings
                )
                SELECT people.*,catalog.*,appointments.*,
                    (SELECT count(*) FROM service_categories) categories,
                    (SELECT count(*) FROM provider_profiles p JOIN users u ON u.id=p.user_id
                        WHERE p.status='ACTIVE' AND NOT p.admin_restricted AND u.status='ACTIVE' AND u.role='PROVIDER') active_profiles
                FROM people CROSS JOIN catalog CROSS JOIN appointments
                """, Map.of());
        return new AdminDtos.Overview(count(totals, "users"), count(totals, "customers"), count(totals, "providers"),
                count(totals, "active_users"), count(totals, "active_profiles"), count(totals, "services"),
                count(totals, "active_services"), count(totals, "categories"), count(totals, "bookings"),
                count(totals, "pending"), count(totals, "confirmed"), count(totals, "completed"),
                count(totals, "cancelled"), activity());
    }

    public List<AdminDtos.Audit> activity() {
        return rows("""
                SELECT id,actor_id,action,target_type,target_id,before_status,after_status,reason,occurred_at
                FROM admin_audit_events ORDER BY occurred_at DESC,id DESC LIMIT 20
                """, Map.of(), AdminDtos.Audit.class);
    }

    public AdminDtos.Analytics analytics(LocalDate from, LocalDate to) {
        var today = LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC);
        to = to == null ? today : to;
        from = from == null ? to.minusDays(29) : from;
        if (from.isBefore(LocalDate.of(2000, 1, 1)) || to.isAfter(today)
                || from.isAfter(to) || ChronoUnit.DAYS.between(from, to) > 89) {
            throw AdminDirectory.invalid("Choose up to 90 UTC dates ending on or before today.");
        }
        var range = Map.of("first", Timestamp.from(from.atStartOfDay().toInstant(ZoneOffset.UTC)),
                "last", Timestamp.from(to.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC)),
                "fromDay", from, "toDay", to);
        var roles = counts("SELECT role label,count(*) count FROM users GROUP BY role ORDER BY role", Map.of());
        var categories = counts("""
                SELECT c.name label,count(s.id) count FROM service_categories c LEFT JOIN services s ON s.category_id=c.id
                GROUP BY c.id,c.name ORDER BY count DESC,c.name LIMIT 30
                """, Map.of());
        var services = counts("SELECT status label,count(*) count FROM services GROUP BY status ORDER BY status", Map.of());
        var bookings = counts("""
                SELECT status label,count(*) count FROM bookings WHERE created_at>=:first AND created_at<:last
                GROUP BY status ORDER BY status
                """, range);
        var trends = rows("""
                WITH daily AS (
                    SELECT (created_at AT TIME ZONE 'UTC')::date AS utc_date, count(*) registrations,0 providers,0 appointments
                    FROM users WHERE created_at>=:first AND created_at<:last GROUP BY 1
                    UNION ALL
                    SELECT (created_at AT TIME ZONE 'UTC')::date,0,count(*),0
                    FROM provider_profiles WHERE created_at>=:first AND created_at<:last GROUP BY 1
                    UNION ALL
                    SELECT (created_at AT TIME ZONE 'UTC')::date,0,0,count(*)
                    FROM bookings WHERE created_at>=:first AND created_at<:last GROUP BY 1
                )
                SELECT days.utc_date::date AS "day",coalesce(sum(registrations),0)::bigint registrations,
                    coalesce(sum(providers),0)::bigint providers,coalesce(sum(appointments),0)::bigint appointments
                FROM generate_series(cast(:fromDay as date)::timestamp,cast(:toDay as date)::timestamp,interval '1 day') days(utc_date)
                LEFT JOIN daily ON daily.utc_date=days.utc_date::date GROUP BY days.utc_date ORDER BY days.utc_date
                """, range, AdminDtos.Trend.class);
        var values = rows("""
                SELECT currency,count(*) count,sum(price) booking_value FROM bookings
                WHERE status='COMPLETED' AND created_at>=:first AND created_at<:last GROUP BY currency ORDER BY currency
                """, range, AdminDtos.Value.class);
        return new AdminDtos.Analytics(from, to, roles, categories, services, bookings, trends, values);
    }

    private List<AdminDtos.Count> counts(String sql, Map<String,?> params) {
        return rows(sql, params, AdminDtos.Count.class);
    }

    private <T> List<T> rows(String sql, Map<String,?> params, Class<T> type) {
        return jdbc.query(sql, params, new DataClassRowMapper<>(type));
    }
}
