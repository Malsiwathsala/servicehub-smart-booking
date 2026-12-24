package com.servicehub.api.review;

import com.servicehub.api.admin.AdminAudit;
import com.servicehub.api.catalog.CatalogVisibility;
import com.servicehub.api.common.error.ApiException;
import com.servicehub.api.common.pagination.PageResponse;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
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
public class Reviews {
    private static final String BASE = " FROM reviews r JOIN bookings b ON b.id=r.booking_id\n";
    private static final String VISIBLE_SERVICE = """
             JOIN services s ON s.id=b.service_id JOIN provider_profiles p ON p.id=b.provider_id
             JOIN users u ON u.id=p.user_id JOIN service_categories c ON c.id=s.category_id
             WHERE r.status='PUBLISHED' AND
             """ + CatalogVisibility.SERVICE;
    private static final String OWNED = "r.id,r.booking_id,b.service_id,b.provider_id,b.service_name,r.rating,r.title,r.content,r.status,r.version,r.created_at,r.updated_at";
    private static final String FEEDBACK = "r.id,b.service_id,b.service_name,r.rating,r.title,r.content,r.status,r.created_at,r.updated_at";
    private static final String PUBLIC = "r.id,r.rating,r.title,r.content,s.name AS service_name,r.created_at";
    private static final String SUMMARY = """
            SELECT round(avg(r.rating),2) AS average_rating,count(*) AS review_count,
                   count(*) FILTER (WHERE r.rating=1) AS one,count(*) FILTER (WHERE r.rating=2) AS two,
                   count(*) FILTER (WHERE r.rating=3) AS three,count(*) FILTER (WHERE r.rating=4) AS four,
                   count(*) FILTER (WHERE r.rating=5) AS five
            """;
    private final NamedParameterJdbcTemplate jdbc;
    private final AdminAudit audit;
    private final Clock clock;

    Reviews(NamedParameterJdbcTemplate jdbc, AdminAudit audit, Clock clock) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.clock = clock;
    }

    private record Booking(String status, Instant endsAt) {}

    public ReviewDtos.Eligibility eligibility(UUID customer, UUID booking) {
        var appointment = booking(customer, booking, "");
        var existing = findOwned(new Query(BASE + " WHERE b.customer_id=:customer AND b.id=:booking")
                .put("customer", customer).put("booking", booking), "");
        boolean complete = eligible(appointment);
        return new ReviewDtos.Eligibility(complete && existing == null, existing != null ? "ALREADY_REVIEWED"
                : complete ? "ELIGIBLE" : "COMPLETED_BOOKING_REQUIRED", existing);
    }

    @Transactional
    public ReviewDtos.Owned create(UUID customer, UUID booking, ReviewDtos.Text input) {
        if (!eligible(booking(customer, booking, " FOR SHARE"))) {
            throw problem(HttpStatus.CONFLICT, "BOOKING_NOT_REVIEWABLE", "Only a completed appointment can be reviewed.");
        }
        var values = text(input).put("booking", booking).put("id", UUID.randomUUID()).put("now", now());
        int inserted = jdbc.update("""
                INSERT INTO reviews(id,booking_id,rating,title,content,created_at,updated_at)
                VALUES (:id,:booking,:rating,:title,:content,:now,:now) ON CONFLICT (booking_id) DO NOTHING
                """, values.params);
        if (inserted == 0) throw problem(HttpStatus.CONFLICT, "REVIEW_EXISTS", "This appointment already has a review.");
        return owned(customer, (UUID) values.params.getValue("id"));
    }

    private Booking booking(UUID customer, UUID id, String lock) {
        return jdbc.query("SELECT status,ends_at FROM bookings WHERE id=:id AND customer_id=:customer" + lock,
                new Query("").put("id",id).put("customer",customer).params, new DataClassRowMapper<>(Booking.class))
                .stream().findFirst().orElseThrow(Reviews::missing);
    }

    private boolean eligible(Booking booking) {
        return "COMPLETED".equals(booking.status()) && !booking.endsAt().isAfter(clock.instant());
    }

    public PageResponse<ReviewDtos.Owned> customer(UUID customer, ReviewDtos.Filter filter) {
        return list(new Query(BASE + " WHERE b.customer_id=:customer").put("customer", customer),
                OWNED, ReviewDtos.Owned.class, filter);
    }

    public ReviewDtos.Owned owned(UUID customer, UUID id) {
        return requireOwned(customerQuery(customer,id), "");
    }

    @Transactional
    public ReviewDtos.Owned edit(UUID customer, UUID id, ReviewDtos.Text input) {
        var query = customerQuery(customer,id);
        var current = requireOwned(query, " FOR UPDATE OF r");
        checkVersion(current, input.version());
        if (current.status() == ReviewDtos.Status.WITHDRAWN) throw locked();
        var values = text(input).put("id",id).put("now",now());
        jdbc.update("""
                UPDATE reviews SET rating=:rating,title=:title,content=:content,updated_at=:now,version=version+1 WHERE id=:id
                """, values.params);
        return requireOwned(query, "");
    }

    @Transactional
    public ReviewDtos.Owned withdraw(UUID customer, UUID id, int version) {
        var query = customerQuery(customer,id);
        var current = requireOwned(query, " FOR UPDATE OF r");
        checkVersion(current, version);
        if (current.status() == ReviewDtos.Status.WITHDRAWN) throw locked();
        setStatus(id, "WITHDRAWN");
        return requireOwned(query, "");
    }

    public PageResponse<ReviewDtos.Feedback> provider(UUID user, ReviewDtos.Filter filter) {
        var query = new Query(BASE + """
                 JOIN provider_profiles p ON p.id=b.provider_id WHERE p.user_id=:user AND r.status<>'WITHDRAWN'
                """).put("user",user);
        return list(query, FEEDBACK, ReviewDtos.Feedback.class, filter);
    }

    public ReviewDtos.Summary providerSummary(UUID user) {
        var query = new Query(BASE + VISIBLE_SERVICE + " AND p.user_id=:user").put("user",user);
        return summary(query);
    }

    public PageResponse<ReviewDtos.PublicReview> publicList(UUID id, boolean provider, ReviewDtos.Filter filter) {
        return list(publicQuery(id, provider), PUBLIC, ReviewDtos.PublicReview.class, filter);
    }

    public ReviewDtos.Summary publicSummary(UUID id, boolean provider) {
        return summary(publicQuery(id, provider));
    }

    private Query publicQuery(UUID id, boolean provider) {
        String visibility = provider
                ? " FROM provider_profiles p JOIN users u ON u.id=p.user_id WHERE p.id=:id AND " + CatalogVisibility.PROVIDER
                : """
                     FROM services s JOIN provider_profiles p ON p.id=s.provider_id JOIN users u ON u.id=p.user_id
                     JOIN service_categories c ON c.id=s.category_id WHERE s.id=:id AND
                    """ + CatalogVisibility.SERVICE;
        var params = new MapSqlParameterSource("id",id);
        if (!Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1" + visibility + ")", params, Boolean.class))) {
            throw missing();
        }
        return new Query(BASE + VISIBLE_SERVICE + (provider ? " AND b.provider_id=:id" : " AND b.service_id=:id")).put("id",id);
    }

    public PageResponse<ReviewDtos.Owned> admin(ReviewDtos.Filter filter) {
        return list(new Query(BASE + " WHERE true"), OWNED, ReviewDtos.Owned.class, filter);
    }

    public ReviewDtos.ModerationDetail adminDetail(UUID id) {
        var review = requireOwned(adminQuery(id), "");
        return new ReviewDtos.ModerationDetail(review, jdbc.query("""
                SELECT actor_id,before_status,after_status,reason,occurred_at FROM admin_audit_events
                 WHERE target_type='REVIEW' AND target_id=:id ORDER BY id DESC LIMIT 50
                """, new MapSqlParameterSource("id",id), new DataClassRowMapper<>(ReviewDtos.Audit.class)));
    }

    @Transactional
    public ReviewDtos.ModerationDetail moderate(UUID actor, UUID id, ReviewDtos.Decision decision) {
        String reason = requiredText(decision.reason(), 300);
        var current = requireOwned(adminQuery(id), " FOR UPDATE OF r");
        checkVersion(current, decision.version());
        String target = decision.status().name();
        if (current.status() == ReviewDtos.Status.WITHDRAWN || current.status().name().equals(target)) throw locked();
        setStatus(id, target);
        audit.record(actor, "CHANGE_STATUS", "REVIEW", id, current.status().name(), target, reason);
        return adminDetail(id);
    }

    private void setStatus(UUID id, String status) {
        jdbc.update("UPDATE reviews SET status=:status,updated_at=:now,version=version+1 WHERE id=:id",
                new Query("").put("status",status).put("now",now()).put("id",id).params);
    }

    private static Query customerQuery(UUID customer, UUID id) {
        return adminQuery(id).put("customer", customer).where(" AND b.customer_id=:customer");
    }

    private static Query adminQuery(UUID id) { return new Query(BASE + " WHERE r.id=:id").put("id",id); }

    private ReviewDtos.Owned requireOwned(Query query, String tail) {
        var review = findOwned(query, tail);
        if (review == null) throw missing();
        return review;
    }

    private ReviewDtos.Owned findOwned(Query query, String tail) {
        return jdbc.query("SELECT " + OWNED + query.sql + tail, query.params, new DataClassRowMapper<>(ReviewDtos.Owned.class))
                .stream().findFirst().orElse(null);
    }

    private ReviewDtos.Summary summary(Query query) {
        return jdbc.queryForObject(SUMMARY + query.sql, query.params, new DataClassRowMapper<>(ReviewDtos.Summary.class));
    }

    private <T> PageResponse<T> list(Query query, String columns, Class<T> type, ReviewDtos.Filter filter) {
        long offset = (long) filter.page() * filter.size();
        if (filter.page() < 0 || filter.size() < 1 || filter.size() > 50 || offset > Integer.MAX_VALUE
                || (filter.rating() != null && (filter.rating() < 1 || filter.rating() > 5))
                || (filter.q() != null && filter.q().length() > 100)) throw invalid();
        query.filter("r.rating","rating",filter.rating()).filter("r.status","status",
                filter.status() == null ? null : filter.status().name())
                .filter("b.service_id","serviceId",filter.serviceId()).filter("b.provider_id","providerId",filter.providerId());
        if (filter.q() != null && !filter.q().isBlank()) {
            query.where(" AND (strpos(lower(r.content),:q)>0 OR strpos(lower(r.title),:q)>0 OR strpos(lower(b.service_name),:q)>0)")
                    .put("q",clean(filter.q()).toLowerCase(Locale.ROOT));
        }
        String order = switch (filter.order()) {
            case OLDEST -> "r.created_at ASC, r.id ASC";
            case HIGHEST -> "r.rating DESC, r.created_at DESC, r.id DESC";
            case LOWEST -> "r.rating ASC, r.created_at DESC, r.id DESC";
            case NEWEST -> "r.created_at DESC, r.id DESC";
        };
        long count = jdbc.queryForObject("SELECT count(*)" + query.sql, query.params, Long.class);
        query.put("size",filter.size()).put("offset",offset);
        var results = jdbc.query("SELECT " + columns + query.sql + " ORDER BY " + order + " LIMIT :size OFFSET :offset",
                query.params, new DataClassRowMapper<>(type));
        return new PageResponse<>(results,filter.page(),filter.size(),count,(int) Math.min(Integer.MAX_VALUE,(count + filter.size() - 1) / filter.size()));
    }

    private static Query text(ReviewDtos.Text input) {
        if (input.title() != null && input.title().length() > 100) throw invalid();
        String title = input.title() == null ? "" : clean(input.title());
        String content = requiredText(input.content(), 2000);
        return new Query("").put("title",title.isBlank() ? null : title)
                .put("content",content).put("rating",input.rating().intValueExact());
    }

    // A safe domain error keeps rejected review text out of framework validation diagnostics.
    private static String requiredText(String input, int max) {
        if (input == null || input.isBlank() || input.length() > max) throw invalid();
        return clean(input);
    }

    private static String clean(String input) {
        if (input.indexOf(0) >= 0) throw invalid();
        return input.strip();
    }

    private Timestamp now() { return Timestamp.from(clock.instant()); }

    private static void checkVersion(ReviewDtos.Owned record, Integer version) {
        if (version == null) throw invalid();
        if (record.version() != version) {
            throw problem(HttpStatus.CONFLICT,"REVIEW_CHANGED","Read the latest review before making another change.");
        }
    }

    private static ApiException missing() { return problem(HttpStatus.NOT_FOUND,"REVIEW_RESOURCE_NOT_FOUND","The requested record is unavailable."); }
    private static ApiException invalid() { return problem(HttpStatus.BAD_REQUEST,"INVALID_REVIEW_INPUT","Check the rating, text, page or review version."); }
    private static ApiException locked() { return problem(HttpStatus.CONFLICT,"REVIEW_STATUS_CONFLICT","The review is not eligible for this change."); }

    private static ApiException problem(HttpStatus status, String code, String message) {
        return new ApiException(status,code,"Review request could not be completed",message);
    }

    private static final class Query {
        private final StringBuilder sql;
        private final MapSqlParameterSource params = new MapSqlParameterSource();

        Query(String sql) { this.sql = new StringBuilder(sql); }
        Query put(String key, Object value) { params.addValue(key,value); return this; }
        Query where(String clause) { sql.append(clause); return this; }
        Query filter(String column, String key, Object value) {
            return value == null ? this : where(" AND " + column + "=:" + key).put(key,value);
        }
    }
}
