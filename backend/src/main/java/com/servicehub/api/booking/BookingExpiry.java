package com.servicehub.api.booking;

import com.servicehub.api.provider.ProviderProfiles;
import java.time.Clock;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
class BookingExpiry {
    private final ProviderProfiles profiles;
    private final BookingReservations reservations;
    private final Clock clock;

    BookingExpiry(ProviderProfiles profiles, BookingReservations reservations, Clock clock) {
        this.profiles = profiles;
        this.reservations = reservations;
        this.clock = clock;
    }

    @Transactional
    public void expireProvider(UUID provider) {
        profiles.lock(provider);
        reservations.expire(provider, clock.instant());
    }
}
