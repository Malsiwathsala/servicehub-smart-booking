package com.servicehub.api.booking;

import java.time.Clock;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

@Configuration
@EnableScheduling
@Profile("!local")
class BookingExpirySchedule {
    private final BookingExpiry expiry;
    private final BookingReservations reservations;
    private final Clock clock;

    BookingExpirySchedule(BookingExpiry expiry, BookingReservations reservations, Clock clock) {
        this.expiry = expiry;
        this.reservations = reservations;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${app.booking.expiry-sweep-ms:60000}",
            initialDelayString = "${app.booking.expiry-sweep-ms:60000}")
    public void sweep() {
        for (var provider : reservations.dueProviders(clock.instant())) {
            expiry.expireProvider(provider);
        }
    }
}
