package com.servicehub.api.catalog;

import com.servicehub.api.common.pagination.PageResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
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
            @RequestParam(defaultValue = "20") int size) {
        return categories.all(page, size);
    }

    @PostMapping("/api/admin/categories")
    @ResponseStatus(HttpStatus.CREATED)
    @SecurityRequirement(name = "bearerAuth")
    CatalogDtos.AdminCategory create(@Valid @RequestBody CatalogDtos.CategoryRequest request) {
        return categories.create(request);
    }

    @PutMapping("/api/admin/categories/{id}")
    @SecurityRequirement(name = "bearerAuth")
    CatalogDtos.AdminCategory update(@PathVariable UUID id, @Valid @RequestBody CatalogDtos.CategoryRequest request) {
        return categories.update(id, request);
    }

    @PatchMapping("/api/admin/categories/{id}/status")
    @SecurityRequirement(name = "bearerAuth")
    CatalogDtos.AdminCategory status(@PathVariable UUID id, @Valid @RequestBody CatalogDtos.CategoryStatusRequest request) {
        return categories.status(id, request.active());
    }
}
