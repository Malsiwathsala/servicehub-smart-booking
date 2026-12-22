package com.servicehub.api.availability;

import com.servicehub.api.booking.BookingReservations;
import com.servicehub.api.common.error.ApiException;
import com.servicehub.api.common.pagination.PageResponse;
import com.servicehub.api.common.time.AppointmentTimes;
import com.servicehub.api.provider.ProviderProfiles;
import java.time.*;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
class AvailabilityManagement {
    private final ProviderProfiles profiles;
    private final AvailabilityStore store;
    private final BookingReservations bookings;
    private final Clock clock;

    AvailabilityManagement(ProviderProfiles profiles, AvailabilityStore store, BookingReservations bookings, Clock clock) {
        this.profiles = profiles;
        this.store = store;
        this.bookings = bookings;
        this.clock = clock;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AvailabilityDtos.Schedule own(UUID userId) {
        return store.schedule(profiles.own(userId).id()).view();
    }

    @Transactional
    public AvailabilityDtos.Schedule replace(UUID userId, AvailabilityDtos.ScheduleRequest request) {
        var schedule = validate(request);
        UUID provider = profiles.lockOwn(userId);
        Instant now = clock.instant();
        bookings.expire(provider, now);
        if (bookings.active(provider, now, null, now).stream()
                .anyMatch(booking -> !WorkingTime.fits(schedule, booking.start(), booking.end()))) {
            throw conflict();
        }
        store.replace(provider, schedule, now);
        return schedule.view();
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageResponse<AvailabilityDtos.ExceptionView> exceptions(UUID userId, Instant from, Instant to, int page, int size) {
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE ||
                !AppointmentTimes.optionalBound(from) || !AppointmentTimes.optionalBound(to) ||
                (from != null && to != null && !from.isBefore(to))) {
            throw invalid("Invalid date range or pagination.");
        }
        return PageResponse.from(store.exceptions(profiles.own(userId).id(), from, to, PageRequest.of(page, size)));
    }

    @Transactional
    public AvailabilityDtos.ExceptionView create(UUID userId, AvailabilityDtos.ExceptionRequest request) {
        UUID provider = profiles.lockOwn(userId);
        Instant now = clock.instant();
        validateException(provider, null, request, now);
        UUID id = UUID.randomUUID();
        store.insert(provider, id, request, now);
        return store.find(provider, id);
    }

    @Transactional
    public AvailabilityDtos.ExceptionView update(UUID userId, UUID id, AvailabilityDtos.ExceptionRequest request) {
        UUID provider = profiles.lockOwn(userId);
        store.find(provider, id);
        Instant now = clock.instant();
        validateException(provider, id, request, now);
        store.update(provider, id, request, now);
        return store.find(provider, id);
    }

    @Transactional
    public void delete(UUID userId, UUID id) {
        store.delete(profiles.lockOwn(userId), id);
    }

    private void validateException(UUID provider, UUID id, AvailabilityDtos.ExceptionRequest request, Instant now) {
        Instant start = request.startsAt();
        Instant end = request.endsAt();
        if (!AppointmentTimes.supported(start) || !AppointmentTimes.supported(end) || !start.isBefore(end)
                || !end.isAfter(now) || Duration.between(start, end).compareTo(Duration.ofDays(366)) > 0
                || start.getNano() % 1000 != 0 || end.getNano() % 1000 != 0) {
            throw invalid("Unavailability must end in the future, have a positive duration of at most 366 days and use microsecond precision.");
        }
        if (store.overlapping(provider, start, end).stream().anyMatch(item -> !item.id().equals(id))) {
            throw invalid("Unavailability periods cannot overlap.");
        }
        bookings.expire(provider, now);
        Instant effectiveStart = start.isAfter(now) ? start : now;
        if (!bookings.active(provider, effectiveStart, end, now).isEmpty()) {
            throw conflict();
        }
    }

    private static AvailabilityStore.Schedule validate(AvailabilityDtos.ScheduleRequest request) {
        String zone = request.timeZone() == null ? "Asia/Colombo" : request.timeZone();
        if (!ZoneId.getAvailableZoneIds().contains(zone)) {
            throw invalid("Use a valid IANA time zone.");
        }
        List<AvailabilityStore.Period> periods = request.periods().stream().map(period -> {
            int start = minute(period.startTime());
            int end = minute(period.endTime());
            if (start >= end || start >= 1440 || end > 1440) {
                throw invalid("A working period must end after it starts on the same local day.");
            }
            return new AvailabilityStore.Period(period.dayOfWeek(), start, end);
        }).sorted(Comparator.comparing(AvailabilityStore.Period::day).thenComparingInt(AvailabilityStore.Period::start)).toList();
        for (int i = 1; i < periods.size(); i++) {
            var previous = periods.get(i - 1);
            var current = periods.get(i);
            if (current.day() == previous.day() && current.start() < previous.end()) {
                throw invalid("Working periods on the same day cannot overlap.");
            }
        }
        return new AvailabilityStore.Schedule(ZoneId.of(zone), periods);
    }

    private static int minute(String time) {
        if ("24:00".equals(time)) return 1440;
        try {
            LocalTime value = LocalTime.parse(time);
            if (value.getSecond() != 0 || value.getNano() != 0) throw invalid("Use HH:mm working times.");
            return value.getHour() * 60 + value.getMinute();
        } catch (DateTimeException ex) {
            throw invalid("Use valid HH:mm working times.");
        }
    }

    static ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND, "AVAILABILITY_EXCEPTION_NOT_FOUND", "Exception not found",
                "The availability exception was not found.");
    }

    private static ApiException conflict() {
        return new ApiException(HttpStatus.CONFLICT, "AVAILABILITY_CONFLICT", "Availability conflicts with bookings",
                "Cancel or reschedule affected active appointments before changing availability.");
    }

    private static ApiException invalid(String detail) {
        return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_AVAILABILITY", "Invalid availability", detail);
    }
}
