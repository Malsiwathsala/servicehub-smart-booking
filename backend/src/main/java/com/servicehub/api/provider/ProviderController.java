package com.servicehub.api.provider;

import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("!local")
class ProviderController {
    private final ProviderProfiles profiles;

    ProviderController(ProviderProfiles profiles) {
        this.profiles = profiles;
    }

    @GetMapping("/api/provider/profile")
    @SecurityRequirement(name = "bearerAuth")
    ProviderDtos.PrivateProfile own(@AuthenticationPrincipal Jwt jwt) {
        return profiles.own(UUID.fromString(jwt.getSubject()));
    }

    @PutMapping("/api/provider/profile")
    @SecurityRequirement(name = "bearerAuth")
    ProviderDtos.PrivateProfile upsert(@AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody ProviderDtos.ProfileRequest request) {
        return profiles.upsert(UUID.fromString(jwt.getSubject()), request);
    }

    @GetMapping("/api/providers/{id}")
    ProviderDtos.PublicProfile publicProfile(@PathVariable UUID id) {
        return profiles.publicProfile(id);
    }
}
