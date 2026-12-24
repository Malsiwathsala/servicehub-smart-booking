package com.servicehub.api.catalog;

import com.servicehub.api.common.error.ApiException;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;

final class CatalogPagination {
    private CatalogPagination() {}

    static PageRequest categories(int page, int size) {
        validate(page, size);
        return PageRequest.of(page, size, Sort.by(Sort.Order.asc("name").ignoreCase(), Sort.Order.asc("id")));
    }

    static PageRequest services(int page, int size, String sort, String direction) {
        validate(page, size);
        if (!List.of("price", "name", "createdAt").contains(sort)
                || !List.of("asc", "desc").contains(direction)) {
            throw invalid("Sort must be price, name or createdAt, with asc or desc direction.");
        }
        Sort.Direction order = Sort.Direction.fromString(direction);
        Sort.Order primary = new Sort.Order(order, sort);
        if ("name".equals(sort)) {
            primary = primary.ignoreCase();
        }
        return PageRequest.of(page, size, Sort.by(primary, new Sort.Order(order, "id")));
    }

    static PageRequest discovery(int page, int size, String sort, String direction) {
        if (!List.of("rating", "reviewCount").contains(sort)) return services(page, size, sort, direction);
        validate(page, size);
        if (!List.of("asc", "desc").contains(direction)) throw invalid("Direction must be asc or desc.");
        return PageRequest.of(page, size);
    }

    private static void validate(int page, int size) {
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE) {
            throw invalid("Page must be nonnegative and size must be between 1 and 100.");
        }
    }

    static ApiException invalid(String detail) {
        return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FILTER", "Invalid request parameter", detail);
    }
}
