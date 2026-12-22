package com.servicehub.api.catalog;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "service_categories")
class ServiceCategory {
    @Id
    UUID id;
    @Column(nullable = false, length = 100)
    String name;
    @Column(nullable = false, length = 1000)
    String description;
    @Column(nullable = false, unique = true, length = 100)
    String slug;
    @Column(nullable = false)
    boolean active;
    @Column(name = "created_at", nullable = false)
    Instant createdAt;
    @Column(name = "updated_at", nullable = false)
    Instant updatedAt;

    protected ServiceCategory() {}

    CatalogDtos.PublicCategory publicView() {
        return new CatalogDtos.PublicCategory(id, name, description, slug);
    }

    CatalogDtos.AdminCategory adminView() {
        return new CatalogDtos.AdminCategory(id, name, description, slug, active, createdAt, updatedAt);
    }
}
