package com.servicehub.api.review;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class ReviewDtos {
    private ReviewDtos() {}

    enum Status { PUBLISHED, HIDDEN, WITHDRAWN }
    enum Moderation { HIDDEN, PUBLISHED }
    enum Order { NEWEST, OLDEST, HIGHEST, LOWEST }

    record Text(@NotNull @Min(1) @Max(5) @Digits(integer = 1, fraction = 0) BigDecimal rating,
                @Schema(maxLength = 100) String title,
                @Schema(maxLength = 2000, requiredMode = Schema.RequiredMode.REQUIRED) String content,
                @PositiveOrZero Integer version) {
        @Override public String toString() { return "ReviewText[redacted]"; }
    }
    record Version(@NotNull @PositiveOrZero Integer version) {}
    record Decision(@NotNull Moderation status, @NotNull @PositiveOrZero Integer version,
                    @Schema(maxLength = 300, requiredMode = Schema.RequiredMode.REQUIRED) String reason) {
        @Override public String toString() { return "ReviewDecision[redacted]"; }
    }
    record PublicReview(UUID id, int rating, String title, String content, String serviceName, Instant createdAt) {
        @Override public String toString() { return "PublicReview[redacted]"; }
    }
    record Feedback(UUID id, UUID serviceId, String serviceName, int rating, String title, String content,
                    Status status, Instant createdAt, Instant updatedAt) {
        @Override public String toString() { return "ReviewFeedback[redacted]"; }
    }
    record Owned(UUID id, UUID bookingId, UUID serviceId, UUID providerId, String serviceName, int rating,
                 String title, String content, Status status, int version, Instant createdAt, Instant updatedAt) {
        @Override public String toString() { return "OwnedReview[redacted]"; }
    }
    record Eligibility(boolean eligible, String reason, Owned review) {}
    public record Summary(BigDecimal averageRating, long reviewCount, long one, long two, long three, long four, long five) {}
    record Audit(UUID actorId, String beforeStatus, String afterStatus, String reason, Instant occurredAt) {
        @Override public String toString() { return "ReviewAudit[redacted]"; }
    }
    record ModerationDetail(Owned review, List<Audit> history) {}
    record Filter(Integer rating, Status status, UUID serviceId, UUID providerId, String q, Order order, int page, int size) {}
}
