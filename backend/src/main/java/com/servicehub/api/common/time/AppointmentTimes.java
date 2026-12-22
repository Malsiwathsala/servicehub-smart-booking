package com.servicehub.api.common.time;

import java.time.Instant;

public final class AppointmentTimes {
    private static final Instant MIN = Instant.parse("0001-01-01T00:00:00Z");
    private static final Instant MAX = Instant.parse("9999-12-31T23:59:59.999999Z");

    private AppointmentTimes() {}

    public static boolean supported(Instant value) {
        return value != null && !value.isBefore(MIN) && !value.isAfter(MAX);
    }

    public static boolean optionalBound(Instant value) {
        return value == null || supported(value);
    }
}
