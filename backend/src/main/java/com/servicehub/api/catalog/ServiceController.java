package com.servicehub.api.catalog;

import com.servicehub.api.common.pagination.PageResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("!local")
class ServiceController {
    private final ServiceManagement management;
    private final ServiceDiscovery discovery;

    ServiceController(ServiceManagement management, ServiceDiscovery discovery) {
        this.management = management;
        this.discovery = discovery;
    }

    @GetMapping("/api/services")
    PageResponse<CatalogDtos.PublicService> browse(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false) UUID providerId,
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @RequestParam(required = false) String location,
            @RequestParam(required = false) String currency,
            @RequestParam(required = false) BigDecimal minRating,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "createdAt") String sort, @RequestParam(defaultValue = "desc") String direction) {
        return discovery.browse(new ServiceDiscovery.Filters(q, categoryId, providerId, minPrice, maxPrice, location, currency, minRating),
                page, size, sort, direction);
    }

    @GetMapping("/api/services/{id}")
    CatalogDtos.PublicService detail(@PathVariable UUID id) {
        return discovery.detail(id);
    }

    @GetMapping("/api/provider/services")
    @SecurityRequirement(name = "bearerAuth")
    PageResponse<CatalogDtos.OwnedService> own(@AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "createdAt") String sort, @RequestParam(defaultValue = "desc") String direction) {
        return management.own(UUID.fromString(jwt.getSubject()), page, size, sort, direction);
    }

    @GetMapping("/api/provider/services/{id}")
    @SecurityRequirement(name = "bearerAuth")
    CatalogDtos.OwnedService ownDetail(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return management.own(UUID.fromString(jwt.getSubject()), id);
    }

    @PostMapping("/api/provider/services")
    @ResponseStatus(HttpStatus.CREATED)
    @SecurityRequirement(name = "bearerAuth")
    CatalogDtos.OwnedService create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CatalogDtos.ServiceRequest request) {
        return management.create(UUID.fromString(jwt.getSubject()), request);
    }

    @PutMapping("/api/provider/services/{id}")
    @SecurityRequirement(name = "bearerAuth")
    CatalogDtos.OwnedService update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
            @Valid @RequestBody CatalogDtos.ServiceRequest request) {
        return management.update(UUID.fromString(jwt.getSubject()), id, request);
    }

    @PatchMapping("/api/provider/services/{id}/status")
    @SecurityRequirement(name = "bearerAuth")
    CatalogDtos.OwnedService status(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
            @Valid @RequestBody CatalogDtos.ServiceStatusRequest request) {
        return management.status(UUID.fromString(jwt.getSubject()), id, request.status());
    }

    @DeleteMapping("/api/provider/services/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @SecurityRequirement(name = "bearerAuth")
    void archive(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        management.archive(UUID.fromString(jwt.getSubject()), id);
    }
}
