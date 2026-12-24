package com.servicehub.api.booking;

import com.servicehub.api.availability.AvailabilityCalculator;
import com.servicehub.api.catalog.BookableServices;
import com.servicehub.api.common.error.ApiException;
import com.servicehub.api.common.pagination.PageResponse;
import com.servicehub.api.provider.ProviderProfiles;
import com.servicehub.api.user.Role;
import com.servicehub.api.user.UserAccounts;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.SQLException;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;

@Service
@Profile("!local")
@Validated
public class BookingService {
    private final BookingStore store;
    private final BookingReservations reservations;
    private final BookingExpiry expiry;
    private final ProviderProfiles profiles;
    private final BookableServices services;
    private final AvailabilityCalculator availability;
    private final UserAccounts users;
    private final Clock clock;
    private final int pendingMinutes;

    BookingService(BookingStore store, BookingReservations reservations, BookingExpiry expiry, ProviderProfiles profiles,
                   BookableServices services, AvailabilityCalculator availability, UserAccounts users, Clock clock,
                   @Value("${app.booking.pending-ttl-minutes:30}") int pendingMinutes) {
        if (pendingMinutes < 1 || pendingMinutes > 1440) throw new IllegalArgumentException("Pending TTL must be 1-1440 minutes");
        this.store = store;
        this.reservations = reservations;
        this.expiry = expiry;
        this.profiles = profiles;
        this.services = services;
        this.availability = availability;
        this.users = users;
        this.clock = clock;
        this.pendingMinutes = pendingMinutes;
    }

    @Transactional
    public BookingDtos.Detail create(@NotNull UUID customer, @NotNull @Valid BookingDtos.CreateRequest request, String key) {
        requireRole(customer, Role.CUSTOMER);
        if (key != null && !key.matches("[A-Za-z0-9._:-]{1,100}")) {
            throw invalid("Idempotency-Key must be 1-100 letters, digits or ._:- characters.");
        }
        String address = clean(request.customerAddress());
        String notes = clean(request.customerNotes());
        String hash = key == null ? null : fingerprint(request.serviceId(), request.startsAt(), address, notes);
        UUID provider = services.providerId(request.serviceId());
        profiles.lock(provider);
        Instant now = clock.instant();
        reservations.expire(provider, now);
        if (key != null) {
            var existing = store.idempotent(customer, key);
            if (existing.isPresent()) {
                if (!hash.equals(existing.get().requestHash())) throw idempotencyConflict();
                return store.detail(existing.get());
            }
        }
        var service = services.lockEligible(request.serviceId());
        address = addressFor(service, address);
        Instant start = request.startsAt();
        Instant end = end(start, service.durationMinutes());
        availability.requireAvailable(provider, start, end, now, null);
        UUID id = UUID.randomUUID();
        try {
            store.insert(id, customer, service, start, end, expires(now, start), address, notes, key, hash, now);
        } catch (DataIntegrityViolationException ex) {
            throw translate(ex, key != null);
        }
        return record(BookingStore.Scope.CUSTOMER, customer, id, "CREATED", customer, Role.CUSTOMER, null, now);
    }

    @Transactional
    public BookingDtos.Detail reschedule(@NotNull UUID customer, @NotNull UUID id, @NotNull @Valid BookingDtos.RescheduleRequest request) {
        requireRole(customer, Role.CUSTOMER);
        UUID provider = store.owned(BookingStore.Scope.CUSTOMER, customer, id).view().providerId();
        profiles.lock(provider);
        Instant now = clock.instant();
        reservations.expire(provider, now);
        var current = store.owned(BookingStore.Scope.CUSTOMER, customer, id).view();
        requireFutureActive(current, now);
        var service = services.lockEligible(current.serviceId());
        Instant start = request.startsAt();
        Instant end = end(start, service.durationMinutes());
        String address = addressFor(service, request.customerAddress() == null ? current.customerAddress() : clean(request.customerAddress()));
        availability.requireAvailable(provider, start, end, now, id);
        try {
            store.reschedule(id, service, start, end, expires(now, start), address, now);
        } catch (DataIntegrityViolationException ex) {
            throw translate(ex, false);
        }
        return record(BookingStore.Scope.CUSTOMER, customer, id, "RESCHEDULED", customer, Role.CUSTOMER, current.status(), now);
    }

    @Transactional
    public BookingDtos.Detail cancelCustomer(@NotNull UUID customer, @NotNull UUID id, @NotBlank @Size(max = 500) String reason) {
        requireRole(customer, Role.CUSTOMER);
        UUID provider = store.owned(BookingStore.Scope.CUSTOMER, customer, id).view().providerId();
        profiles.lock(provider);
        return transition(BookingStore.Scope.CUSTOMER, customer, provider, id, customer, Role.CUSTOMER,
                BookingDtos.Status.CANCELLED, reason);
    }

    @Transactional
    public BookingDtos.Detail changeProvider(@NotNull UUID actor, @NotNull UUID id, @NotNull BookingDtos.Status target,
                                             @Size(max = 500) String reason) {
        requireRole(actor, Role.PROVIDER);
        if ((target == BookingDtos.Status.CANCELLED || target == BookingDtos.Status.REJECTED) && clean(reason) == null) {
            throw invalid("A cancellation or rejection reason is required.");
        }
        UUID provider = profiles.lockOwn(actor);
        if (target == BookingDtos.Status.PENDING) throw invalid("Provider cannot set the pending status.");
        return transition(BookingStore.Scope.PROVIDER, provider, provider, id, actor, Role.PROVIDER, target, reason);
    }

    public BookingDtos.Detail customerDetail(UUID customer, UUID id) {
        requireRole(customer, Role.CUSTOMER);
        return detail(BookingStore.Scope.CUSTOMER, customer, id);
    }

    /** Owner-scoped snapshot for a caller that already holds the provider lock. */
    public BookingDtos.Detail customerSnapshot(UUID customer, UUID id) {
        requireRole(customer, Role.CUSTOMER);
        return store.readDetail(BookingStore.Scope.CUSTOMER, customer, id);
    }

    public BookingDtos.Detail providerDetail(UUID actor, UUID id) {
        requireRole(actor, Role.PROVIDER);
        return detail(BookingStore.Scope.PROVIDER, profiles.own(actor).id(), id);
    }

    public PageResponse<BookingDtos.BookingView> customerList(UUID actor, BookingDtos.Filters filters) {
        requireRole(actor, Role.CUSTOMER);
        return list(BookingStore.Scope.CUSTOMER, actor, filters);
    }

    public PageResponse<BookingDtos.BookingView> customerSnapshotList(UUID actor, BookingDtos.Filters filters) {
        requireRole(actor, Role.CUSTOMER);
        return store.list(BookingStore.Scope.CUSTOMER, actor, filters, clock.instant());
    }

    public PageResponse<BookingDtos.BookingView> providerList(UUID actor, BookingDtos.Filters filters) {
        requireRole(actor, Role.PROVIDER);
        return list(BookingStore.Scope.PROVIDER, profiles.own(actor).id(), filters);
    }

    public PageResponse<BookingDtos.BookingView> adminList(UUID actor, BookingDtos.Filters filters) {
        requireRole(actor, Role.ADMIN);
        var page = list(BookingStore.Scope.ADMIN, null, filters);
        return new PageResponse<>(page.items().stream().map(BookingDtos.BookingView::administrativeSummary).toList(),
                page.page(), page.size(), page.totalItems(), page.totalPages());
    }

    private BookingDtos.Detail transition(BookingStore.Scope scope, UUID owner, UUID provider, UUID id, UUID actor,
                                          Role role, BookingDtos.Status target, String reason) {
        // Confirm ownership before performing any expiry maintenance for this provider.
        store.owned(scope, owner, id);
        Instant now = clock.instant();
        reservations.expire(provider, now);
        var current = store.owned(scope, owner, id).view();
        switch (target) {
            case CANCELLED -> requireFutureActive(current, now);
            case CONFIRMED, REJECTED -> {
                if (current.status() != BookingDtos.Status.PENDING || !current.startsAt().isAfter(now)) throw invalidTransition();
            }
            case COMPLETED -> {
                if (current.status() != BookingDtos.Status.CONFIRMED || current.endsAt().isAfter(now)) throw invalidTransition();
            }
            default -> throw invalidTransition();
        }
        store.transition(id, target, clean(reason), now);
        return record(scope, owner, id, "STATUS_CHANGED", actor, role, current.status(), now);
    }

    private BookingDtos.Detail record(BookingStore.Scope scope, UUID owner, UUID id, String event, UUID actor,
                                     Role role, BookingDtos.Status previous, Instant now) {
        var current = store.owned(scope, owner, id);
        store.event(current.view(), event, actor, role.name(), previous, now);
        return store.detail(current);
    }

    private BookingDtos.Detail detail(BookingStore.Scope scope, UUID owner, UUID id) {
        var current = store.owned(scope, owner, id);
        if (current.view().status() == BookingDtos.Status.PENDING
                && !current.view().pendingExpiresAt().isAfter(clock.instant())) {
            expiry.expireProvider(current.view().providerId());
        }
        return store.readDetail(scope, owner, id);
    }

    private PageResponse<BookingDtos.BookingView> list(BookingStore.Scope scope, UUID owner, BookingDtos.Filters filters) {
        Instant now = clock.instant();
        for (UUID provider : store.dueProviders(scope, owner, now)) {
            expiry.expireProvider(provider);
        }
        return store.list(scope, owner, filters, now);
    }

    private void requireRole(UUID id, Role role) {
        if (users.findById(id).filter(UserAccounts.Account::active).filter(user -> user.role() == role).isEmpty()) {
            throw new AccessDeniedException("Booking access denied");
        }
    }

    private static void requireFutureActive(BookingDtos.BookingView booking, Instant now) {
        if ((booking.status() != BookingDtos.Status.PENDING && booking.status() != BookingDtos.Status.CONFIRMED)
                || !booking.startsAt().isAfter(now)) throw invalidTransition();
    }

    private Instant expires(Instant now, Instant start) {
        Instant ttl = now.plus(pendingMinutes, ChronoUnit.MINUTES);
        return ttl.isBefore(start) ? ttl : start;
    }

    private static Instant end(Instant start, int duration) {
        try {
            return start.plus(duration, ChronoUnit.MINUTES);
        } catch (DateTimeException | ArithmeticException ex) {
            throw AvailabilityCalculator.unavailable();
        }
    }

    private static String addressFor(BookableServices.Details service, String address) {
        if (!"ON_SITE".equals(service.deliveryMode())) return null;
        if (address == null) throw invalid("A customer address is required for ON_SITE appointments.");
        return address;
    }

    private static String clean(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private static String fingerprint(UUID service, Instant start, String address, String notes) {
        String value = service + "|" + start + "|" + field(address) + field(notes);
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private static String field(String value) { return value == null ? "-1:" : value.length() + ":" + value; }

    private static RuntimeException translate(DataIntegrityViolationException ex, boolean hasKey) {
        for (Throwable cause = ex; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql) {
                if ("23P01".equals(sql.getSQLState())) return AvailabilityCalculator.unavailable();
                if (hasKey && "23505".equals(sql.getSQLState())) return idempotencyConflict();
            }
        }
        return ex;
    }

    static ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND, "BOOKING_NOT_FOUND", "Booking not found", "The booking was not found.");
    }

    static ApiException invalid(String detail) {
        return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_BOOKING", "Invalid booking request", detail);
    }

    private static ApiException invalidTransition() {
        return new ApiException(HttpStatus.CONFLICT, "INVALID_BOOKING_TRANSITION", "Booking cannot be changed",
                "The booking status or appointment time does not permit this action.");
    }

    private static ApiException idempotencyConflict() {
        return new ApiException(HttpStatus.CONFLICT, "IDEMPOTENCY_CONFLICT", "Idempotency key already used",
                "Use a new idempotency key for a different booking request.");
    }
}
