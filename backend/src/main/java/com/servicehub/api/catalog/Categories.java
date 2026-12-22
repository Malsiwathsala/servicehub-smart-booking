package com.servicehub.api.catalog;

import com.servicehub.api.common.error.ApiException;
import com.servicehub.api.common.pagination.PageResponse;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
class Categories {
    private final ServiceCategoryRepository categories;
    private final Clock clock;

    Categories(ServiceCategoryRepository categories, Clock clock) {
        this.categories = categories;
        this.clock = clock;
    }

    PageResponse<CatalogDtos.PublicCategory> active(int page, int size) {
        return PageResponse.from(categories.findByActiveTrue(CatalogPagination.categories(page, size))
                .map(ServiceCategory::publicView));
    }

    PageResponse<CatalogDtos.AdminCategory> all(int page, int size) {
        return PageResponse.from(categories.findAll(CatalogPagination.categories(page, size)).map(ServiceCategory::adminView));
    }

    @Transactional
    public CatalogDtos.AdminCategory create(CatalogDtos.CategoryRequest request) {
        Instant now = clock.instant();
        ServiceCategory category = new ServiceCategory();
        category.id = UUID.randomUUID();
        category.active = true;
        category.createdAt = now;
        return save(category, request);
    }

    @Transactional
    public CatalogDtos.AdminCategory update(UUID id, CatalogDtos.CategoryRequest request) {
        return save(find(id), request);
    }

    @Transactional
    public CatalogDtos.AdminCategory status(UUID id, boolean active) {
        ServiceCategory category = find(id);
        category.active = active;
        category.updatedAt = clock.instant();
        return categories.saveAndFlush(category).adminView();
    }

    void requireActive(UUID id) {
        if (categories.findById(id).filter(category -> category.active).isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_CATEGORY", "Invalid category",
                    "Select an existing active category.");
        }
    }

    private CatalogDtos.AdminCategory save(ServiceCategory category, CatalogDtos.CategoryRequest request) {
        category.name = request.name().strip();
        category.description = request.description().strip();
        category.slug = request.slug();
        category.updatedAt = clock.instant();
        try {
            return categories.saveAndFlush(category).adminView();
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(HttpStatus.CONFLICT, "CATEGORY_SLUG_EXISTS", "Category slug already exists",
                    "Use a unique category slug.");
        }
    }

    private ServiceCategory find(UUID id) {
        return categories.lockById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND,
                "CATEGORY_NOT_FOUND", "Category not found", "The category was not found."));
    }
}
