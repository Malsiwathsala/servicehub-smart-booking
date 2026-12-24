package com.servicehub.api.catalog;

import com.servicehub.api.common.pagination.PageResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("!local")
class CategoryController {
    private final Categories categories;

    CategoryController(Categories categories) {
        this.categories = categories;
    }

    @GetMapping("/api/categories")
    PageResponse<CatalogDtos.PublicCategory> active(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return categories.active(page, size);
    }

    @GetMapping("/api/admin/categories")
    @SecurityRequirement(name = "bearerAuth")
    PageResponse<CatalogDtos.AdminCategory> all(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size, @RequestParam(required = false) String q,
            @RequestParam(required = false) Boolean active) {
        return categories.all(page, size, q, active);
    }

    @GetMapping("/api/admin/categories/by-slug/{slug}")
    @SecurityRequirement(name = "bearerAuth")
    CatalogDtos.AdminCategory bySlug(@PathVariable String slug) {
        return categories.bySlug(slug);
    }

    @PostMapping("/api/admin/categories")
    @ResponseStatus(HttpStatus.CREATED)
    @SecurityRequirement(name = "bearerAuth")
    CatalogDtos.AdminCategory create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CatalogDtos.CategoryRequest request) {
        return categories.create(UUID.fromString(jwt.getSubject()), request);
    }

    @GetMapping("/api/admin/categories/{id}")
    @SecurityRequirement(name = "bearerAuth")
    CatalogDtos.AdminCategory detail(@PathVariable UUID id) {
        return categories.detail(id);
    }

    @PutMapping("/api/admin/categories/{id}")
    @SecurityRequirement(name = "bearerAuth")
    CatalogDtos.AdminCategory update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
            @Valid @RequestBody CatalogDtos.CategoryRequest request) {
        return categories.update(UUID.fromString(jwt.getSubject()), id, request);
    }

    @PatchMapping("/api/admin/categories/{id}/status")
    @SecurityRequirement(name = "bearerAuth")
    CatalogDtos.AdminCategory status(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
            @Valid @RequestBody CatalogDtos.CategoryStatusRequest request) {
        return categories.status(UUID.fromString(jwt.getSubject()), id, request.active());
    }
}
