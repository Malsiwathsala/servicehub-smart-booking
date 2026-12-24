package com.servicehub.api.ai;

import com.servicehub.api.catalog.BookableServices;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

final class AiDtos {
    private AiDtos() {}

    enum Action { CREATE, CANCEL, RESCHEDULE }
    record Title(String title) {}
    record Input(UUID requestId, String message) {
        @Override public String toString() { return "AiInput[redacted]"; }
    }
    record Confirmation(String address, String notes, String reason) {
        @Override public String toString() { return "Confirmation[redacted]"; }
    }
    record Conversation(UUID id, String title, Instant createdAt, Instant activityAt) {}
    record Message(long sequence, UUID requestId, String role, String status, String content, JsonNode metadata, Instant createdAt) {
        @Override public String toString() { return "AiMessage[redacted]"; }
    }
    record Fact(String type, Object data) {}
    record Reply(String type, String text, List<Fact> facts) {}
    record ResponseMetadata(String type, List<Fact> facts, UUID proposalId, boolean appointmentMutationExecuted) {}
    record Terms(UUID serviceId, UUID providerId, String name, BigDecimal price, String currency, int durationMinutes,
                 String deliveryMode, String serviceLocation) {
        static Terms from(BookableServices.Details details) {
            return new Terms(details.id(), details.providerId(), details.name(), details.price(), details.currency(),
                    details.durationMinutes(), details.deliveryMode(), details.serviceLocation());
        }
    }
    record Snapshot(Terms terms, Instant originalStart, String originalStatus, Long originalEvent, String timeZone) {}
    record ActionResult(UUID bookingId, String status, Instant startsAt, Instant endsAt, long eventId) {}
    record Proposal(UUID id, UUID conversationId, Action type, String status, UUID bookingId,
                    UUID serviceId, Instant startsAt, Snapshot snapshot, ActionResult result, Instant createdAt, Instant expiresAt) {}
}
