package com.servicehub.api.catalog;

import com.servicehub.api.common.error.ApiException;
import java.math.BigDecimal;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
public class BookableServices {
    public record Details(UUID id, UUID providerId, String name, BigDecimal price, String currency,
                          int durationMinutes, String deliveryMode, String serviceLocation) {}

    private static final String ELIGIBLE = """
            SELECT s.id,s.provider_id,s.name,s.price,s.currency,s.duration_minutes,s.delivery_mode,s.service_location
            FROM services s JOIN provider_profiles p ON p.id=s.provider_id
            JOIN users u ON u.id=p.user_id JOIN service_categories c ON c.id=s.category_id
            WHERE s.id=? AND s.status='ACTIVE' AND p.status='ACTIVE' AND NOT p.admin_restricted AND c.active
              AND u.status='ACTIVE' AND u.role='PROVIDER'
            """;
    private final JdbcTemplate jdbc;

    BookableServices(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Details visible(UUID id) {
        return select(id, false);
    }

    public UUID providerId(UUID serviceId) {
        return jdbc.query("SELECT provider_id FROM services WHERE id=?",
                (rs, row) -> rs.getObject(1, UUID.class), serviceId).stream().findFirst().orElseThrow(BookableServices::missing);
    }

    // Caller holds the provider profile row lock before taking service/category/account locks.
    @Transactional(propagation = Propagation.MANDATORY)
    public Details lockEligible(UUID id) {
        return select(id, true);
    }

    private Details select(UUID id, boolean lock) {
        return jdbc.query(ELIGIBLE + (lock ? " FOR SHARE OF s,c,u" : ""),
                (rs, row) -> new Details(rs.getObject("id", UUID.class), rs.getObject("provider_id", UUID.class),
                        rs.getString("name"), rs.getBigDecimal("price"), rs.getString("currency"),
                        rs.getInt("duration_minutes"), rs.getString("delivery_mode"), rs.getString("service_location")), id)
                .stream().findFirst().orElseThrow(BookableServices::missing);
    }

    private static ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND, "SERVICE_NOT_FOUND", "Service unavailable",
                "The requested service is unavailable.");
    }
}
