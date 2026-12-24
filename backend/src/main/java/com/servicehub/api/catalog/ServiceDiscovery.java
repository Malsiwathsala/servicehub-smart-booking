package com.servicehub.api.catalog;

import com.servicehub.api.common.error.ApiException;
import com.servicehub.api.common.pagination.PageResponse;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Currency;
import java.util.Locale;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
public class ServiceDiscovery {
    private static final BigDecimal MAX_PRICE = new BigDecimal("9999999999.99");
    private static final String SELECT = """
            SELECT s.id,s.provider_id,p.business_name,s.category_id,c.name AS category_name,c.slug,
                   s.name,s.description,s.price,s.currency,s.duration_minutes,s.delivery_mode,s.service_location,s.created_at,
                   ratings.average_rating,ratings.review_count
            """;
    private static final String VISIBLE = """
            FROM services s
            JOIN provider_profiles p ON p.id=s.provider_id
            JOIN users u ON u.id=p.user_id
            JOIN service_categories c ON c.id=s.category_id
            """;
    private static final String RATINGS = """
            LEFT JOIN LATERAL (
              SELECT round(avg(r.rating),2) AS average_rating,count(*) AS review_count
              FROM bookings b JOIN reviews r ON r.booking_id=b.id
              WHERE b.service_id=s.id AND r.status='PUBLISHED'
            ) ratings ON true
            """;
    private static final String PUBLIC = " WHERE " + CatalogVisibility.SERVICE;
    private final NamedParameterJdbcTemplate jdbc;

    ServiceDiscovery(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public record Filters(String q, UUID categoryId, UUID providerId, BigDecimal minPrice, BigDecimal maxPrice,
            String location, String currency, BigDecimal minRating) {}

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageResponse<CatalogDtos.PublicService> browse(Filters filters, int page, int size, String sort, String direction) {
        PageRequest pageable = CatalogPagination.discovery(page, size, sort, direction);
        validate(filters);
        StringBuilder where = new StringBuilder(PUBLIC);
        MapSqlParameterSource params = new MapSqlParameterSource();
        if (filters.q() != null && !filters.q().isBlank()) {
            where.append(" AND (lower(s.name) LIKE :query ESCAPE '!' OR lower(s.description) LIKE :query ESCAPE '!')");
            params.addValue("query", pattern(filters.q()));
        }
        if (filters.categoryId() != null) {
            where.append(" AND s.category_id=:category");
            params.addValue("category", filters.categoryId());
        }
        if (filters.providerId() != null) {
            where.append(" AND s.provider_id=:provider");
            params.addValue("provider", filters.providerId());
        }
        if (filters.minPrice() != null) {
            where.append(" AND s.price>=:minPrice");
            params.addValue("minPrice", filters.minPrice());
        }
        if (filters.maxPrice() != null) {
            where.append(" AND s.price<=:maxPrice");
            params.addValue("maxPrice", filters.maxPrice());
        }
        if (filters.location() != null && !filters.location().isBlank()) {
            where.append("""
                     AND (lower(s.service_location) LIKE :location ESCAPE '!'
                       OR (s.delivery_mode<>'ONLINE' AND (lower(p.city) LIKE :location ESCAPE '!'
                           OR lower(p.service_location) LIKE :location ESCAPE '!')))
                    """);
            params.addValue("location", pattern(filters.location()));
        }
        if (filters.currency() != null) {
            where.append(" AND s.currency=:currency");
            params.addValue("currency", filters.currency());
        }
        if (filters.minRating() != null) {
            where.append(" AND ratings.average_rating>=:minRating");
            params.addValue("minRating",filters.minRating());
        }
        Long total = jdbc.queryForObject("SELECT count(*) " + VISIBLE + (filters.minRating() == null ? "" : RATINGS) + where, params, Long.class);
        String column = switch (sort) {
            case "price" -> "s.price";
            case "name" -> "lower(s.name)";
            case "createdAt" -> "s.created_at";
            case "rating" -> "ratings.average_rating";
            case "reviewCount" -> "NULLIF(ratings.review_count,0)";
            default -> throw CatalogPagination.invalid("Unsupported sort field.");
        };
        String order = "asc".equals(direction) ? " ASC" : " DESC";
        params.addValue("limit", size).addValue("offset", pageable.getOffset());
        var items = jdbc.query(SELECT + VISIBLE + RATINGS + where + " ORDER BY " + column + order + " NULLS LAST, s.id" + order
                + " LIMIT :limit OFFSET :offset", params, ServiceDiscovery::map);
        return PageResponse.from(new PageImpl<>(items, pageable, total));
    }

    public CatalogDtos.PublicService detail(UUID id) {
        return jdbc.query(SELECT + VISIBLE + RATINGS + PUBLIC + " AND s.id=:id", new MapSqlParameterSource("id", id), ServiceDiscovery::map)
                .stream().findFirst().orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND,
                        "SERVICE_NOT_FOUND", "Service not found", "The service was not found."));
    }

    private static CatalogDtos.PublicService map(ResultSet rs, int row) throws SQLException {
        return new CatalogDtos.PublicService(rs.getObject("id", UUID.class), rs.getObject("provider_id", UUID.class),
                rs.getString("business_name"), rs.getObject("category_id", UUID.class),
                rs.getString("category_name"), rs.getString("slug"), rs.getString("name"), rs.getString("description"),
                rs.getBigDecimal("price"), rs.getString("currency"), rs.getInt("duration_minutes"),
                CatalogDtos.DeliveryMode.valueOf(rs.getString("delivery_mode")), rs.getString("service_location"),
                rs.getTimestamp("created_at").toInstant(),rs.getBigDecimal("average_rating"),rs.getLong("review_count"));
    }

    private static String pattern(String value) {
        return "%" + value.strip().toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
    }

    private static void validate(Filters filters) {
        if (filters.minRating() != null && (filters.minRating().scale() > 2
                || filters.minRating().compareTo(BigDecimal.ONE) < 0 || filters.minRating().compareTo(BigDecimal.valueOf(5)) > 0)) {
            throw CatalogPagination.invalid("Minimum rating must be between 1 and 5 with up to two decimals.");
        }
        if ((filters.q() != null && filters.q().length() > 200)
                || (filters.location() != null && filters.location().length() > 200)) {
            throw CatalogPagination.invalid("Search and location must be at most 200 characters.");
        }
        if (invalidPrice(filters.minPrice()) || invalidPrice(filters.maxPrice())
                || (filters.minPrice() != null && filters.maxPrice() != null
                    && filters.minPrice().compareTo(filters.maxPrice()) > 0)) {
            throw CatalogPagination.invalid("Price bounds must be between 0 and 9999999999.99, with up to two decimal places and minPrice no greater than maxPrice.");
        }
        if (filters.currency() != null) {
            try {
                Currency.getInstance(filters.currency());
            } catch (IllegalArgumentException ex) {
                throw CatalogPagination.invalid("Currency must be a valid ISO 4217 code.");
            }
        }
    }

    private static boolean invalidPrice(BigDecimal value) {
        return value != null && (value.signum() < 0 || value.scale() > 2 || value.scale() < -10
                || value.compareTo(MAX_PRICE) > 0);
    }
}
