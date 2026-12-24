package com.servicehub.api.booking;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class BookingDtos {
    private BookingDtos() {}

    public enum Status { PENDING, CONFIRMED, COMPLETED, CANCELLED, REJECTED }

    public record CreateRequest(@NotNull UUID serviceId, @NotNull Instant startsAt,
            @Size(max = 500) String customerAddress, @Size(max = 1000) String customerNotes) {
        @Override public String toString() { return "CreateRequest[redacted]"; }
    }

    public record RescheduleRequest(@NotNull Instant startsAt, @Size(max = 500) String customerAddress) {
        @Override public String toString() { return "RescheduleRequest[redacted]"; }
    }

    public record ReasonRequest(@NotBlank @Size(max = 500) String reason) {
        @Override public String toString() { return "ReasonRequest[redacted]"; }
    }

    public record BookingView(UUID id, UUID customerId, UUID providerId, UUID serviceId, Instant startsAt,
            Instant endsAt, Status status, Instant pendingExpiresAt, String serviceName, BigDecimal price,
            String currency, int durationMinutes, String deliveryMode, String serviceLocation,
            String customerAddress, String customerNotes, String reason, Instant createdAt, Instant updatedAt) {
        @Override public String toString() { return "BookingView[redacted]"; }

        BookingView administrativeSummary() {
            return new BookingView(id,customerId,providerId,serviceId,startsAt,endsAt,status,pendingExpiresAt,
                    serviceName,price,currency,durationMinutes,deliveryMode,serviceLocation,null,null,null,createdAt,updatedAt);
        }
    }

    public record EventView(long id, String eventType, UUID actorId, String actorRole, Status previousStatus,
            Status newStatus, Instant startsAt, Instant endsAt, String serviceName, BigDecimal price,
            String currency, int durationMinutes, String deliveryMode, String reason, Instant occurredAt) {
        @Override public String toString() { return "EventView[redacted]"; }
    }

    public record Detail(BookingView booking, List<EventView> events) {}

    public record Filters(Status status, Instant from, Instant to, boolean upcoming, int page,
                          int size, String sort, String direction) {}
}
