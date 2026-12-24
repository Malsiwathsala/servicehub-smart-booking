package com.servicehub.api.availability;

import com.servicehub.api.booking.BookingReservations;
import com.servicehub.api.catalog.BookableServices;
import com.servicehub.api.common.error.ApiException;
import com.servicehub.api.common.time.AppointmentTimes;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
public class AvailabilityCalculator {
    private final AvailabilityStore store;
    private final BookingReservations reservations;
    private final BookableServices services;
    private final Clock clock;
    private final int interval;

    AvailabilityCalculator(AvailabilityStore store, BookingReservations reservations, BookableServices services,
            Clock clock, @Value("${app.booking.slot-interval-minutes:15}") int interval) {
        if (interval < 1 || interval > 60) {
            throw new IllegalArgumentException("Slot interval must be between 1 and 60 minutes");
        }
        this.store = store;
        this.reservations = reservations;
        this.services = services;
        this.clock = clock;
        this.interval = interval;
    }

    public String timeZone(UUID providerId) {
        return store.schedule(providerId).zone().getId();
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AvailabilityDtos.Slots slots(UUID serviceId, LocalDate from, LocalDate to) {
        if (from.isAfter(to) || ChronoUnit.DAYS.between(from, to) >= 31 || from.getYear() < 1 || to.getYear() > 9999) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_DATE_RANGE", "Invalid date range",
                    "Specify an inclusive range of at most 31 local dates.");
        }
        var service = services.visible(serviceId);
        var schedule = store.schedule(service.providerId());
        Instant now = clock.instant();
        Instant rangeStart = from.atStartOfDay(schedule.zone()).toInstant();
        Instant rangeEnd = to.plusDays(1).atStartOfDay(schedule.zone()).toInstant();
        if (!AppointmentTimes.supported(rangeStart) || !AppointmentTimes.supported(rangeEnd)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_DATE_RANGE", "Invalid date range",
                    "The requested dates are outside the supported timestamp range.");
        }
        var blocked = blocked(service.providerId(), rangeStart, rangeEnd, now, null);
        List<AvailabilityDtos.Slot> slots = new ArrayList<>();
        for (LocalDate day = from; !day.isAfter(to); day = day.plusDays(1)) {
            for (var period : schedule.periods()) {
                if (period.day() != day.getDayOfWeek()) continue;
                var windows = WorkingTime.ranges(day, period, schedule.zone());
                for (int minute = period.start(); minute < period.end(); minute += interval) {
                    LocalDateTime local = day.atStartOfDay().plusMinutes(minute);
                    for (ZoneOffset offset : schedule.zone().getRules().getValidOffsets(local)) {
                        Instant start = local.toInstant(offset);
                        Instant end = start.plus(service.durationMinutes(), ChronoUnit.MINUTES);
                        if (start.isAfter(now) && windows.stream().anyMatch(window -> window.contains(start, end))
                                && blocked.stream().noneMatch(range -> range.overlaps(start, end))) {
                            slots.add(new AvailabilityDtos.Slot(start, end));
                        }
                    }
                }
            }
        }
        slots.sort(Comparator.comparing(AvailabilityDtos.Slot::startsAt));
        return new AvailabilityDtos.Slots(serviceId, schedule.zone().getId(), from, to, interval, service.durationMinutes(), slots);
    }

    /** Called with the provider lock held; excludes the booking being rescheduled. */
    public void requireAvailable(UUID provider, Instant start, Instant end, Instant now, UUID exclude) {
        if (!AppointmentTimes.supported(start) || !AppointmentTimes.supported(end)
                || !start.isAfter(now) || !start.isBefore(end)) throw unavailable();
        var schedule = store.schedule(provider);
        LocalDateTime local;
        try {
            local = LocalDateTime.ofInstant(start, schedule.zone());
        } catch (DateTimeException ex) {
            throw unavailable();
        }
        if (local.getYear() < 1 || local.getYear() > 9999 || local.getSecond() != 0 || local.getNano() != 0) {
            throw unavailable();
        }
        int minute = local.getHour() * 60 + local.getMinute();
        boolean aligned = schedule.periods().stream().anyMatch(period -> period.day() == local.getDayOfWeek()
                && minute >= period.start() && minute < period.end() && (minute - period.start()) % interval == 0
                && WorkingTime.ranges(local.toLocalDate(), period, schedule.zone()).stream()
                        .anyMatch(window -> window.contains(start, end)));
        if (!aligned || blocked(provider, start, end, now, exclude).stream().anyMatch(range -> range.overlaps(start, end))) {
            throw unavailable();
        }
    }

    private List<WorkingTime.Range> blocked(UUID provider, Instant from, Instant to, Instant now, UUID exclude) {
        var ranges = new ArrayList<WorkingTime.Range>();
        reservations.active(provider, from, to, now).stream().filter(booking -> !booking.id().equals(exclude))
                .map(booking -> new WorkingTime.Range(booking.start(), booking.end())).forEach(ranges::add);
        store.overlapping(provider, from, to).stream()
                .map(exception -> new WorkingTime.Range(exception.startsAt(), exception.endsAt())).forEach(ranges::add);
        return ranges;
    }

    public static ApiException unavailable() {
        return new ApiException(HttpStatus.CONFLICT, "SLOT_UNAVAILABLE", "Appointment unavailable",
                "The appointment is no longer available.");
    }
}
