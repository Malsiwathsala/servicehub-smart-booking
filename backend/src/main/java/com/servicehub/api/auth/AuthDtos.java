package com.servicehub.api.auth;

import com.servicehub.api.user.Role;
import com.servicehub.api.user.UserAccounts.Account;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

final class AuthDtos {
    private AuthDtos() {}

    enum RegistrationRole { CUSTOMER, PROVIDER }

    record RegisterRequest(
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(min = 12, max = 72) String password,
            @NotBlank @Size(max = 100) String displayName,
            @NotNull RegistrationRole role) {
        @Override public String toString() { return "RegisterRequest[redacted]"; }
    }

    record LoginRequest(
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(max = 72) String password) {
        @Override public String toString() { return "LoginRequest[redacted]"; }
    }

    record UserProfile(UUID id, String email, String displayName, Role role, Instant createdAt) {
        static UserProfile from(Account user) {
            return new UserProfile(user.id(), user.email(), user.displayName(), user.role(), user.createdAt());
        }
    }

    record TokenResponse(String accessToken, String tokenType, long expiresIn, UserProfile user) {
        @Override public String toString() { return "TokenResponse[redacted]"; }
    }

    record CsrfResponse(String headerName, String token) {
        @Override public String toString() { return "CsrfResponse[redacted]"; }
    }
}
