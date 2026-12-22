package com.servicehub.api.booking;

import com.servicehub.api.catalog.BookableServices;
import com.servicehub.api.common.pagination.PageResponse;
import com.servicehub.api.common.time.AppointmentTimes;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Repository
@Profile("!local")
class BookingStore {
    enum Scope { CUSTOMER, PROVIDER, ADMIN }
    record Stored(BookingDtos.BookingView view, String requestHash) {}

    private final JdbcTemplate jdbc;

    BookingStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    Stored owned(Scope scope, UUID owner, UUID id) {
        return jdbc.query("SELECT * FROM bookings WHERE id=? AND " + ownerColumn(scope) + "=?",
                BookingStore::map, id, owner).stream().findFirst().orElseThrow(BookingService::missing);
    }

    Optional<Stored> idempotent(UUID customer, String key) {
        return jdbc.query("SELECT * FROM bookings WHERE customer_id=? AND idempotency_key=?",
                BookingStore::map, customer, key).stream().findFirst();
    }

    void insert(UUID id, UUID customer, BookableServices.Details service, Instant start, Instant end, Instant expiry,
            String address, String notes, String key, String hash, Instant now) {
        jdbc.update("""
                INSERT INTO bookings(id,customer_id,provider_id,service_id,starts_at,ends_at,status,pending_expires_at,
                    service_name,price,currency,duration_minutes,delivery_mode,service_location,customer_address,
                    customer_notes,idempotency_key,request_hash,created_at,updated_at)
                VALUES (?,?,?,?,?,?,'PENDING',?,?,?,?,?,?,?,?,?,?,?,?,?)
                """, id, customer, service.providerId(), service.id(), time(start), time(end), time(expiry),
                service.name(), service.price(), service.currency(), service.durationMinutes(), service.deliveryMode(),
                service.serviceLocation(), address, notes, key, hash, time(now), time(now));
    }

    void transition(UUID id, BookingDtos.Status status, String reason, Instant now) {
        jdbc.update("UPDATE bookings SET status=?,pending_expires_at=NULL,reason=?,updated_at=? WHERE id=?",
                status.name(), reason, time(now), id);
    }

    void reschedule(UUID id, BookableServices.Details service, Instant start, Instant end, Instant expiry,
            String address, Instant now) {
        jdbc.update("""
                UPDATE bookings SET starts_at=?,ends_at=?,status='PENDING',pending_expires_at=?,reason=NULL,
                    service_name=?,price=?,currency=?,duration_minutes=?,delivery_mode=?,service_location=?,
                    customer_address=?,updated_at=? WHERE id=?
                """, time(start), time(end), time(expiry), service.name(), service.price(), service.currency(),
                service.durationMinutes(), service.deliveryMode(), service.serviceLocation(), address, time(now), id);
    }

    void event(BookingDtos.BookingView booking, String event, UUID actor, String actorRole, BookingDtos.Status previous,
               Instant now) {
        jdbc.update("""
                INSERT INTO booking_events(booking_id,event_type,actor_id,actor_role,previous_status,new_status,
                    starts_at,ends_at,service_name,price,currency,duration_minutes,delivery_mode,reason,occurred_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                """, booking.id(), event, actor, actorRole, previous == null ? null : previous.name(), booking.status().name(),
                time(booking.startsAt()), time(booking.endsAt()), booking.serviceName(), booking.price(), booking.currency(),
                booking.durationMinutes(), booking.deliveryMode(), booking.reason(), time(now));
    }

    BookingDtos.Detail detail(Stored stored) {
        var events = jdbc.query("SELECT * FROM booking_events WHERE booking_id=? ORDER BY id",
                BookingStore::mapEvent, stored.view().id());
        return new BookingDtos.Detail(stored.view(), events);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public BookingDtos.Detail readDetail(Scope scope, UUID owner, UUID id) {
        return detail(owned(scope, owner, id));
    }

    List<UUID> dueProviders(Scope scope, UUID owner, Instant now) {
        String query = "SELECT DISTINCT provider_id FROM bookings WHERE status='PENDING' AND pending_expires_at<=?";
        if (scope == Scope.ADMIN) {
            return jdbc.query(query + " ORDER BY provider_id", (rs, row) -> rs.getObject(1, UUID.class), time(now));
        }
        return jdbc.query(query + " AND " + ownerColumn(scope) + "=? ORDER BY provider_id",
                (rs, row) -> rs.getObject(1, UUID.class), time(now), owner);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageResponse<BookingDtos.BookingView> list(Scope scope, UUID owner, BookingDtos.Filters filters, Instant now) {
        if (filters.page() < 0 || filters.size() < 1 || filters.size() > 100
                || (long) filters.page() * filters.size() > Integer.MAX_VALUE
                || !AppointmentTimes.optionalBound(filters.from()) || !AppointmentTimes.optionalBound(filters.to())
                || (filters.from() != null && filters.to() != null && !filters.from().isBefore(filters.to()))
                || !List.of("asc", "desc").contains(filters.direction())) {
            throw BookingService.invalid("Invalid pagination, date range or sort direction.");
        }
        String column = switch (filters.sort()) {
            case "startsAt" -> "starts_at";
            case "createdAt" -> "created_at";
            case "updatedAt" -> "updated_at";
            default -> throw BookingService.invalid("Sort must be startsAt, createdAt or updatedAt.");
        };
        var where = new StringBuilder(" FROM bookings WHERE 1=1");
        var args = new ArrayList<Object>();
        if (scope != Scope.ADMIN) {
            where.append(" AND ").append(ownerColumn(scope)).append("=?");
            args.add(owner);
        }
        if (filters.status() != null) {
            where.append(" AND status=?");
            args.add(filters.status().name());
        }
        if (filters.from() != null) {
            where.append(" AND starts_at>=?");
            args.add(time(filters.from()));
        }
        if (filters.to() != null) {
            where.append(" AND starts_at<?");
            args.add(time(filters.to()));
        }
        if (filters.upcoming()) {
            where.append(" AND starts_at>? AND status IN ('PENDING','CONFIRMED')");
            args.add(time(now));
        }
        long total = jdbc.queryForObject("SELECT count(*)" + where, Long.class, args.toArray());
        var page = PageRequest.of(filters.page(), filters.size());
        args.add(page.getPageSize());
        args.add(page.getOffset());
        String order = "asc".equals(filters.direction()) ? " ASC" : " DESC";
        var items = jdbc.query("SELECT *" + where + " ORDER BY " + column + order + ",id" + order + " LIMIT ? OFFSET ?",
                (rs, row) -> map(rs, row).view(), args.toArray());
        return PageResponse.from(new PageImpl<>(items, page, total));
    }

    private static String ownerColumn(Scope scope) {
        return switch (scope) {
            case CUSTOMER -> "customer_id";
            case PROVIDER -> "provider_id";
            case ADMIN -> throw new IllegalArgumentException("Administrator scope has no owner column");
        };
    }

    private static Stored map(ResultSet rs, int row) throws SQLException {
        return new Stored(new BookingDtos.BookingView(rs.getObject("id", UUID.class), rs.getObject("customer_id", UUID.class),
                rs.getObject("provider_id", UUID.class), rs.getObject("service_id", UUID.class), instant(rs,"starts_at"),
                instant(rs,"ends_at"), BookingDtos.Status.valueOf(rs.getString("status")), instant(rs,"pending_expires_at"),
                rs.getString("service_name"), rs.getBigDecimal("price"), rs.getString("currency"), rs.getInt("duration_minutes"),
                rs.getString("delivery_mode"), rs.getString("service_location"), rs.getString("customer_address"),
                rs.getString("customer_notes"), rs.getString("reason"), instant(rs,"created_at"), instant(rs,"updated_at")),
                rs.getString("request_hash"));
    }

    private static BookingDtos.EventView mapEvent(ResultSet rs, int row) throws SQLException {
        String previous = rs.getString("previous_status");
        return new BookingDtos.EventView(rs.getLong("id"), rs.getString("event_type"), rs.getObject("actor_id", UUID.class),
                rs.getString("actor_role"), previous == null ? null : BookingDtos.Status.valueOf(previous),
                BookingDtos.Status.valueOf(rs.getString("new_status")), instant(rs,"starts_at"), instant(rs,"ends_at"),
                rs.getString("service_name"), rs.getBigDecimal("price"), rs.getString("currency"), rs.getInt("duration_minutes"),
                rs.getString("delivery_mode"), rs.getString("reason"), instant(rs,"occurred_at"));
    }

    private static Timestamp time(Instant value) { return Timestamp.from(value); }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        Timestamp timestamp = rs.getTimestamp(column);
        return timestamp == null ? null : timestamp.toInstant();
    }
}
