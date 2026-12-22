package com.servicehub.api.catalog;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "services")
class ServiceOffering {
    @Id
    UUID id;
    @Column(name = "provider_id", nullable = false)
    UUID providerId;
    @Column(name = "category_id", nullable = false)
    UUID categoryId;
    @Column(nullable = false, length = 150)
    String name;
    @Column(nullable = false, length = 2000)
    String description;
    @Column(nullable = false, precision = 12, scale = 2)
    BigDecimal price;
    @Column(nullable = false, length = 3)
    String currency;
    @Column(name = "duration_minutes", nullable = false)
    int durationMinutes;
    @Enumerated(EnumType.STRING)
    @Column(name = "delivery_mode", nullable = false, length = 16)
    CatalogDtos.DeliveryMode deliveryMode;
    @Column(name = "service_location", length = 200)
    String serviceLocation;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    CatalogDtos.ServiceStatus status;
    @Column(name = "created_at", nullable = false)
    Instant createdAt;
    @Column(name = "updated_at", nullable = false)
    Instant updatedAt;

    protected ServiceOffering() {}

    CatalogDtos.OwnedService view() {
        return new CatalogDtos.OwnedService(id, providerId, categoryId, name, description, price, currency,
                durationMinutes, deliveryMode, serviceLocation, status, createdAt, updatedAt);
    }
}
