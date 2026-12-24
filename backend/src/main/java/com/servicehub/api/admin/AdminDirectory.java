package com.servicehub.api.admin;

import com.servicehub.api.common.error.ApiException;
import com.servicehub.api.common.pagination.PageResponse;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.DataClassRowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
class AdminDirectory {
    private static final String USERS = " FROM users u WHERE true";
    private static final String USER_COLS = "u.id,u.email,u.display_name,u.role,u.status,u.created_at,u.updated_at";
    private static final String PROVIDERS = " FROM provider_profiles p JOIN users u ON u.id=p.user_id WHERE true";
    private static final String PUBLIC_PROFILE = "p.status='ACTIVE' AND NOT p.admin_restricted AND u.status='ACTIVE' AND u.role='PROVIDER'";
    private static final String PROVIDER_COLS = """
            p.id,p.user_id,p.business_name,p.description,p.city,p.service_location,p.status,
            u.status account_status,p.admin_restricted restricted,(%s) publicly_visible,p.created_at
            """.formatted(PUBLIC_PROFILE);
    private static final String SERVICES = """
             FROM services s JOIN provider_profiles p ON p.id=s.provider_id JOIN users u ON u.id=p.user_id
             JOIN service_categories c ON c.id=s.category_id WHERE true
            """;
    private static final String SERVICE_COLS = """
            s.id,s.provider_id,p.business_name,s.category_id,c.name category_name,s.name,s.description,s.status,
            s.price,s.currency,s.duration_minutes,s.delivery_mode,(s.status='ACTIVE' AND c.active AND %s) publicly_visible,s.created_at
            """.formatted(PUBLIC_PROFILE);
    private static final String BOOKINGS = """
             FROM bookings b JOIN provider_profiles p ON p.id=b.provider_id
             LEFT JOIN provider_availability_settings a ON a.provider_id=b.provider_id WHERE true
            """;
    private static final String BOOKING_COLS = """
            b.id,b.customer_id,b.provider_id,p.business_name,b.service_id,b.service_name,b.status,b.starts_at,b.ends_at,
            b.created_at,b.updated_at,b.price,b.currency,b.duration_minutes,b.delivery_mode,a.time_zone
            """;
    private static final Map<String,String> BOOKING_SORT = Map.of("startsAt", "b.starts_at", "createdAt", "b.created_at", "updatedAt", "b.updated_at");
    private final NamedParameterJdbcTemplate jdbc;
    private final AdminAudit audit;
    private final Clock clock;

    AdminDirectory(NamedParameterJdbcTemplate jdbc, AdminAudit audit, Clock clock) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.clock = clock;
    }

    record Page(int page, int size, String sort, String direction) {}

    public PageResponse<AdminDtos.User> users(String q, Enum<?> role, Enum<?> status, Page page) {
        var query = new Query(USERS).search(q, "u.display_name", "u.email").filter("u.role", role)
                .filter("u.status", status);
        return list(query, USER_COLS, AdminDtos.User.class, page, "u.id",
                Map.of("createdAt", "u.created_at", "name", "lower(u.display_name)", "email", "lower(u.email)"));
    }

    public AdminDtos.User user(UUID id) {
        return one(new Query(USERS).filter("u.id", id), USER_COLS, AdminDtos.User.class, "");
    }

    public PageResponse<AdminDtos.Provider> providers(String q, Enum<?> status, Boolean restricted, Boolean visible, Page page) {
        var query = new Query(PROVIDERS).search(q, "p.business_name", "p.city").filter("p.status", status)
                .filter("p.admin_restricted", restricted).filter("(" + PUBLIC_PROFILE + ")", visible);
        return list(query, PROVIDER_COLS, AdminDtos.Provider.class, page, "p.id",
                Map.of("createdAt", "p.created_at", "name", "lower(p.business_name)"));
    }

    public AdminDtos.ProviderDetail provider(UUID id) {
        var profile = profile(id, "");
        var counts = jdbc.queryForMap("""
                SELECT (SELECT count(*) FROM services WHERE provider_id=:id) services,
                       (SELECT count(*) FROM services WHERE provider_id=:id AND status='ACTIVE') active_services,
                       (SELECT count(*) FROM bookings WHERE provider_id=:id) appointments,
                       (SELECT count(*) FROM bookings WHERE provider_id=:id AND status='COMPLETED') completed
                """, Map.of("id", id));
        return new AdminDtos.ProviderDetail(profile, count(counts, "services"), count(counts, "active_services"),
                count(counts, "appointments"), count(counts, "completed"));
    }

    private AdminDtos.Provider profile(UUID id, String lock) {
        return one(new Query(PROVIDERS).filter("p.id", id), PROVIDER_COLS, AdminDtos.Provider.class, lock);
    }

    public PageResponse<AdminDtos.Service> services(String q, UUID provider, UUID category, Enum<?> status, Page page) {
        var query = new Query(SERVICES).search(q, "s.name", "p.business_name").filter("s.provider_id", provider)
                .filter("s.category_id", category).filter("s.status", status);
        return list(query, SERVICE_COLS, AdminDtos.Service.class, page, "s.id",
                Map.of("createdAt", "s.created_at", "name", "lower(s.name)", "price", "s.price"));
    }

    public AdminDtos.Service service(UUID id) {
        return one(new Query(SERVICES).filter("s.id", id), SERVICE_COLS, AdminDtos.Service.class, "");
    }

    public PageResponse<AdminDtos.Booking> bookings(UUID reference, UUID provider, UUID service, Enum<?> status,
                                                   Instant from, Instant to, Page page) {
        if (from != null && to != null && !from.isBefore(to)) throw invalid("The end must follow the start.");
        var query = new Query(BOOKINGS).filter("b.id", reference).filter("b.provider_id", provider)
                .filter("b.service_id", service).filter("b.status", status)
                .bound("b.starts_at", ">=", from).bound("b.starts_at", "<", to);
        return list(query, BOOKING_COLS, AdminDtos.Booking.class, page, "b.id", BOOKING_SORT);
    }

    public AdminDtos.BookingDetail booking(UUID id) {
        var booking = one(new Query(BOOKINGS).filter("b.id", id), BOOKING_COLS, AdminDtos.Booking.class, "");
        var events = jdbc.query("""
                SELECT id,event_type,actor_role,previous_status,new_status,starts_at,ends_at,occurred_at,
                       service_name,price,currency FROM booking_events WHERE booking_id=:id ORDER BY id DESC LIMIT 100
                """, Map.of("id", id), new DataClassRowMapper<>(AdminDtos.Event.class));
        return new AdminDtos.BookingDetail(booking, events);
    }

    @Transactional
    public AdminDtos.User changeUser(UUID actor, UUID id, AdminDtos.AccountChange change) {
        var user = one(new Query(USERS).filter("u.id", id), USER_COLS, AdminDtos.User.class, " FOR UPDATE OF u");
        if (actor.equals(id) || "ADMIN".equals(user.role())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ADMIN_ACCOUNT_PROTECTED", "Administrator account protected",
                    "Administrator accounts are managed by the provisioning operator.");
        }
        String targetStatus = change.status().name();
        if (targetStatus.equals(user.status())) return user;
        var params = Map.of("id", id, "status", targetStatus, "now", Timestamp.from(clock.instant()));
        jdbc.update("UPDATE users SET status=:status,updated_at=:now WHERE id=:id", params);
        if (change.status() == AdminDtos.AccountStatus.DISABLED) {
            jdbc.update("UPDATE refresh_token_families SET revoked_at=:now WHERE user_id=:id AND revoked_at IS NULL", params);
        }
        audit.record(actor, "CHANGE_STATUS", "USER", id, user.status(), targetStatus, change.reason().strip());
        return user(id);
    }

    @Transactional
    public AdminDtos.ProviderDetail restrictProvider(UUID actor, UUID id, AdminDtos.Restriction change) {
        var profile = profile(id, " FOR UPDATE OF p");
        if (profile.restricted() != change.restricted()) {
            jdbc.update("UPDATE provider_profiles SET admin_restricted=:restricted WHERE id=:id",
                    Map.of("id", id, "restricted", change.restricted()));
            audit.record(actor, "RESTRICT_VISIBILITY", "PROVIDER", id, visibility(profile.restricted()),
                    visibility(change.restricted()), change.reason().strip());
        }
        return provider(id);
    }

    private static String visibility(boolean restricted) { return restricted ? "RESTRICTED" : "UNRESTRICTED"; }

    private <T> T one(Query query, String columns, Class<T> type, String tail) {
        return jdbc.query("SELECT " + columns + query.sql + tail, query.params, new DataClassRowMapper<>(type)).stream()
                .findFirst().orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "ADMIN_RESOURCE_NOT_FOUND",
                        "Resource not found", "The requested record was not found."));
    }

    private <T> PageResponse<T> list(Query query, String columns, Class<T> type, Page page, String id, Map<String,String> sort) {
        String order = sort.get(page.sort());
        long offset = (long) page.page() * page.size();
        if (page.page() < 0 || page.size() < 1 || page.size() > 100 || offset > Integer.MAX_VALUE
                || order == null || !List.of("asc", "desc").contains(page.direction())) {
            throw invalid("Use a supported sort and direction, a nonnegative page and size from 1 to 100.");
        }
        long total = jdbc.queryForObject("SELECT count(*)" + query.sql, query.params, Long.class);
        query.params.addValue("limit", page.size()).addValue("offset", offset);
        String direction = page.direction().equals("asc") ? " ASC" : " DESC";
        var rows = jdbc.query("SELECT " + columns + query.sql + " ORDER BY " + order + direction + "," + id
                + direction + " LIMIT :limit OFFSET :offset", query.params, new DataClassRowMapper<>(type));
        return new PageResponse<>(rows, page.page(), page.size(), total, (int) Math.min(Integer.MAX_VALUE,
                (total + page.size() - 1) / page.size()));
    }

    static long count(Map<String,Object> row, String field) { return ((Number) row.get(field)).longValue(); }

    static ApiException invalid(String detail) {
        return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FILTER", "Invalid request parameter", detail);
    }

    private static class Query {
        private final StringBuilder sql;
        private final MapSqlParameterSource params = new MapSqlParameterSource();

        Query(String base) { sql = new StringBuilder(base); }

        Query filter(String column, Object value) {
            return add(column, "=", value instanceof Enum<?> option ? option.name() : value);
        }

        Query bound(String column, String operator, Instant value) {
            return add(column, operator, value == null ? null : Timestamp.from(value));
        }

        private Query add(String column, String operator, Object value) {
            if (value != null) {
                String key = "filter" + params.getValues().size();
                sql.append(" AND ").append(column).append(operator).append(':').append(key);
                params.addValue(key, value);
            }
            return this;
        }

        Query search(String phrase, String first, String second) {
            if (phrase == null || phrase.isBlank()) return this;
            if (phrase.length() > 100) throw invalid("Search must be at most 100 characters.");
            params.addValue("phrase", phrase.strip().toLowerCase(Locale.ROOT));
            sql.append(" AND (strpos(lower(").append(first).append("),:phrase)>0 OR strpos(lower(")
                    .append(second).append("),:phrase)>0)");
            return this;
        }
    }
}
