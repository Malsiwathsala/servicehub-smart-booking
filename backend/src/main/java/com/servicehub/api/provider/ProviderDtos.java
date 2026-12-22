package com.servicehub.api.provider;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

public final class ProviderDtos {
    private ProviderDtos() {}

    public enum Status { ACTIVE, INACTIVE }

    public record ProfileRequest(
            @NotBlank @Size(max = 150) String businessName,
            @NotBlank @Size(max = 2000) String description,
            @Email @Size(max = 254) String publicEmail,
            @Size(max = 40) String publicPhone,
            @NotBlank @Size(max = 100) String city,
            @NotBlank @Size(max = 200) String serviceLocation,
            @NotNull Status status) {}

    public record PrivateProfile(UUID id, UUID userId, String businessName, String description,
            String publicEmail, String publicPhone, String city, String serviceLocation,
            Status status, Instant createdAt, Instant updatedAt) {}

    public record PublicProfile(UUID id, String businessName, String description, String publicEmail,
            String publicPhone, String city, String serviceLocation) {}
}
