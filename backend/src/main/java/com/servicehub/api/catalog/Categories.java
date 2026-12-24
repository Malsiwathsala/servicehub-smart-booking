package com.servicehub.api.catalog;

import com.servicehub.api.admin.AdminAudit;
import com.servicehub.api.common.error.ApiException;
import com.servicehub.api.common.pagination.PageResponse;
import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
public class Categories {
    private final ServiceCategoryRepository categories;
    private final Clock clock;
    private final AdminAudit audit;

    Categories(ServiceCategoryRepository categories, Clock clock, AdminAudit audit) {
        this.categories = categories;
        this.clock = clock;
        this.audit = audit;
    }

    public PageResponse<CatalogDtos.PublicCategory> active(int page, int size) {
        return PageResponse.from(categories.findByActiveTrue(CatalogPagination.categories(page, size))
                .map(ServiceCategory::publicView));
    }

    PageResponse<CatalogDtos.AdminCategory> all(int page, int size, String q, Boolean active) {
        if (q != null && q.length() > 100) throw CatalogPagination.invalid("Search must be at most 100 characters.");
        var pageable = CatalogPagination.categories(page, size);
        var matches = q == null && active == null ? categories.findAll(pageable)
                : categories.search(q == null ? "" : q.strip().toLowerCase(Locale.ROOT), active, pageable);
        return PageResponse.from(matches.map(ServiceCategory::adminView));
    }

    @Transactional
    public CatalogDtos.AdminCategory create(UUID actor, CatalogDtos.CategoryRequest request) {
        Instant now = clock.instant();
        ServiceCategory category = new ServiceCategory();
        category.id = UUID.randomUUID();
        category.active = true;
        category.createdAt = now;
        var saved = save(category, request);
        audit.record(actor, "CREATE", "CATEGORY", saved.id(), null, "ACTIVE", null);
        return saved;
    }

    @Transactional
    public CatalogDtos.AdminCategory update(UUID actor, UUID id, CatalogDtos.CategoryRequest request) {
        var saved = save(find(id), request);
        audit.record(actor, "UPDATE", "CATEGORY", id, null, null, null);
        return saved;
    }

    @Transactional
    public CatalogDtos.AdminCategory status(UUID actor, UUID id, boolean active) {
        ServiceCategory category = find(id);
        if (category.active == active) return category.adminView();
        String previous = category.active ? "ACTIVE" : "INACTIVE";
        category.active = active;
        category.updatedAt = clock.instant();
        var saved = categories.saveAndFlush(category).adminView();
        audit.record(actor, "CHANGE_STATUS", "CATEGORY", id, previous, active ? "ACTIVE" : "INACTIVE", null);
        return saved;
    }

    CatalogDtos.AdminCategory detail(UUID id) {
        return categories.findById(id).map(ServiceCategory::adminView).orElseThrow(Categories::missing);
    }

    CatalogDtos.AdminCategory bySlug(String slug) {
        return categories.findBySlug(slug).map(ServiceCategory::adminView).orElseThrow(Categories::missing);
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
        return categories.lockById(id).orElseThrow(Categories::missing);
    }

    private static ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND, "CATEGORY_NOT_FOUND", "Category not found", "The category was not found.");
    }
}
