package com.servicehub.api.provider;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "provider_profiles")
class ProviderProfile {
    @Id
    UUID id;
    @Column(name = "user_id", nullable = false, unique = true)
    UUID userId;
    @Column(name = "business_name", nullable = false, length = 150)
    String businessName;
    @Column(nullable = false, length = 2000)
    String description;
    @Column(name = "public_email", length = 254)
    String publicEmail;
    @Column(name = "public_phone", length = 40)
    String publicPhone;
    @Column(nullable = false, length = 100)
    String city;
    @Column(name = "service_location", nullable = false, length = 200)
    String serviceLocation;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    ProviderDtos.Status status;
    @Column(name = "created_at", nullable = false)
    Instant createdAt;
    @Column(name = "updated_at", nullable = false)
    Instant updatedAt;

    protected ProviderProfile() {}

    ProviderDtos.PrivateProfile privateView() {
        return new ProviderDtos.PrivateProfile(id, userId, businessName, description, publicEmail,
                publicPhone, city, serviceLocation, status, createdAt, updatedAt);
    }
}
