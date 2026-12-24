package com.servicehub.api.admin;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

final class AdminDtos {
    private AdminDtos() {}

    enum AccountStatus { ACTIVE, DISABLED }
    enum ProfileStatus { ACTIVE, INACTIVE }
    enum ServiceStatus { ACTIVE, INACTIVE, ARCHIVED }
    enum BookingStatus { PENDING, CONFIRMED, COMPLETED, CANCELLED, REJECTED }

    record User(UUID id, String email, String displayName, String role, String status, Instant createdAt, Instant updatedAt) {
        @Override public String toString() { return "AdminUser[redacted]"; }
    }
    record Provider(UUID id, UUID userId, String businessName, String description, String city, String serviceLocation,
                    String status, String accountStatus, boolean restricted, boolean publiclyVisible, Instant createdAt) {}
    record ProviderDetail(Provider profile, long services, long activeServices, long appointments, long completedAppointments) {}
    record Service(UUID id, UUID providerId, String businessName, UUID categoryId, String categoryName, String name,
                   String description, String status, BigDecimal price, String currency, int durationMinutes,
                   String deliveryMode, boolean publiclyVisible, Instant createdAt) {}
    record Booking(UUID id, UUID customerId, UUID providerId, String businessName, UUID serviceId, String serviceName,
                   String status, Instant startsAt, Instant endsAt, Instant createdAt, Instant updatedAt,
                   BigDecimal price, String currency, int durationMinutes, String deliveryMode, String timeZone) {}
    record Event(long id, String eventType, String actorRole, String previousStatus, String newStatus, Instant startsAt,
                 Instant endsAt, Instant occurredAt, String serviceName, BigDecimal price, String currency) {}
    record Audit(long id, UUID actorId, String action, String targetType, UUID targetId, String beforeStatus,
                 String afterStatus, String reason, Instant occurredAt) {
        @Override public String toString() { return "AdminAudit[redacted]"; }
    }
    record BookingDetail(Booking booking, List<Event> events) {}
    record AccountChange(@NotNull AccountStatus status, @NotBlank @Size(max = 300) String reason) {
        @Override public String toString() { return "AccountChange[redacted]"; }
    }
    record Restriction(@NotNull Boolean restricted, @NotBlank @Size(max = 300) String reason) {
        @Override public String toString() { return "Restriction[redacted]"; }
    }
    record Count(String label, long count) {}
    record Trend(LocalDate day, long registrations, long providers, long appointments) {}
    record Value(String currency, long count, BigDecimal bookingValue) {}
    record Overview(long users, long customers, long providers, long activeUsers, long activeProfiles,
                    long services, long activeServices, long categories, long appointments, long pending,
                    long confirmed, long completed, long cancelled, List<Audit> activity) {}
    record Analytics(LocalDate from, LocalDate to, List<Count> roles, List<Count> categories, List<Count> serviceStatuses,
                     List<Count> bookingStatuses, List<Trend> trends, List<Value> completedValues) {}
}
