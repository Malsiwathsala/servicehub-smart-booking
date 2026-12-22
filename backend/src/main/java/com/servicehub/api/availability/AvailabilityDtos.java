package com.servicehub.api.availability;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class AvailabilityDtos {
    private AvailabilityDtos() {}

    public record WorkingPeriod(@NotNull DayOfWeek dayOfWeek,
            @NotNull @Pattern(regexp = "(?:[01][0-9]|2[0-3]):[0-5][0-9]") String startTime,
            @NotNull @Pattern(regexp = "(?:(?:[01][0-9]|2[0-3]):[0-5][0-9]|24:00)") String endTime) {}

    public record ScheduleRequest(@Size(max = 100) String timeZone,
            @NotNull @Size(max = 70) List<@NotNull @Valid WorkingPeriod> periods) {}

    public record Schedule(String timeZone, List<WorkingPeriod> periods) {}

    public record ExceptionRequest(@NotNull Instant startsAt, @NotNull Instant endsAt,
                                   @Size(max = 500) String reason) {}

    public record ExceptionView(UUID id, Instant startsAt, Instant endsAt, String reason,
                                Instant createdAt, Instant updatedAt) {}

    public record Slot(Instant startsAt, Instant endsAt) {}

    public record Slots(UUID serviceId, String timeZone, LocalDate from, LocalDate to,
                        int intervalMinutes, int durationMinutes, List<Slot> slots) {}
}
