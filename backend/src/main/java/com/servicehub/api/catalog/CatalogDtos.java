package com.servicehub.api.catalog;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public final class CatalogDtos {
    private CatalogDtos() {}

    enum ServiceStatus { ACTIVE, INACTIVE, ARCHIVED }
    enum AvailabilityStatus { ACTIVE, INACTIVE }
    public enum DeliveryMode { ON_SITE, AT_PROVIDER, ONLINE }

    record CategoryRequest(
            @NotBlank @Size(max = 100) String name,
            @NotBlank @Size(max = 1000) String description,
            @NotBlank @Size(max = 100) @Pattern(regexp = "[a-z0-9]+(-[a-z0-9]+)*") String slug) {}

    record CategoryStatusRequest(@NotNull Boolean active) {}

    public record PublicCategory(UUID id, String name, String description, String slug) {}
    record AdminCategory(UUID id, String name, String description, String slug, boolean active,
            Instant createdAt, Instant updatedAt) {}

    record ServiceRequest(
            @NotNull UUID categoryId,
            @NotBlank @Size(max = 150) String name,
            @NotBlank @Size(max = 2000) String description,
            @NotNull @DecimalMin("0.01") @Digits(integer = 10, fraction = 2) BigDecimal price,
            @Pattern(regexp = "[A-Z]{3}") String currency,
            @NotNull @Min(1) @Max(1440) Integer durationMinutes,
            @NotNull DeliveryMode deliveryMode,
            @Size(max = 200) String serviceLocation) {}

    record ServiceStatusRequest(@NotNull AvailabilityStatus status) {}

    record OwnedService(UUID id, UUID providerId, UUID categoryId, String name, String description,
            BigDecimal price, String currency, int durationMinutes, DeliveryMode deliveryMode,
            String serviceLocation, ServiceStatus status, Instant createdAt, Instant updatedAt) {}

    public record PublicService(UUID id, UUID providerId, String providerName, UUID categoryId, String categoryName,
            String categorySlug, String name, String description, BigDecimal price, String currency,
            int durationMinutes, DeliveryMode deliveryMode, String serviceLocation, Instant createdAt,
            BigDecimal averageRating, long reviewCount) {}
}
