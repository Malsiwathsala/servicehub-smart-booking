package com.servicehub.api.provider;

import com.servicehub.api.common.error.ApiException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;

@Service
@Profile("!local")
public class ProviderProfiles {
    private final ProviderProfileRepository profiles;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    ProviderProfiles(ProviderProfileRepository profiles, JdbcTemplate jdbc, Clock clock) {
        this.profiles = profiles;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    public ProviderDtos.PrivateProfile own(UUID userId) {
        return profiles.findByUserId(userId).orElseThrow(ProviderProfiles::missing).privateView();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public UUID lockOwn(UUID userId) {
        return jdbc.query("SELECT id FROM provider_profiles WHERE user_id=? FOR UPDATE",
                (rs, row) -> rs.getObject(1, UUID.class), userId).stream().findFirst().orElseThrow(ProviderProfiles::missing);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void lock(UUID providerId) {
        jdbc.query("SELECT id FROM provider_profiles WHERE id=? FOR UPDATE",
                (rs, row) -> rs.getObject(1, UUID.class), providerId).stream().findFirst().orElseThrow(ProviderProfiles::missing);
    }

    @Transactional
    public ProviderDtos.PrivateProfile upsert(UUID userId, ProviderDtos.ProfileRequest request) {
        Timestamp now = Timestamp.from(clock.instant());
        // A single upsert preserves the profile ID and creation time under concurrent requests.
        jdbc.update("""
                INSERT INTO provider_profiles(id,user_id,business_name,description,public_email,public_phone,
                    city,service_location,status,created_at,updated_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)
                ON CONFLICT (user_id) DO UPDATE SET business_name=EXCLUDED.business_name,
                    description=EXCLUDED.description,public_email=EXCLUDED.public_email,
                    public_phone=EXCLUDED.public_phone,city=EXCLUDED.city,
                    service_location=EXCLUDED.service_location,status=EXCLUDED.status,updated_at=EXCLUDED.updated_at
                """, UUID.randomUUID(), userId, request.businessName().strip(), request.description().strip(),
                optional(request.publicEmail()), optional(request.publicPhone()), request.city().strip(),
                request.serviceLocation().strip(), request.status().name(), now, now);
        return own(userId);
    }

    public ProviderDtos.PublicProfile publicProfile(UUID id) {
        return jdbc.query("""
                SELECT p.id,p.business_name,p.description,p.public_email,p.public_phone,p.city,p.service_location
                FROM provider_profiles p JOIN users u ON u.id=p.user_id
                WHERE p.id=? AND p.status='ACTIVE' AND NOT p.admin_restricted AND u.status='ACTIVE' AND u.role='PROVIDER'
                """, (rs, row) -> new ProviderDtos.PublicProfile(rs.getObject("id", UUID.class),
                rs.getString("business_name"), rs.getString("description"), rs.getString("public_email"),
                rs.getString("public_phone"), rs.getString("city"), rs.getString("service_location")), id)
                .stream().findFirst().orElseThrow(ProviderProfiles::missing);
    }

    private static String optional(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private static ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND, "PROVIDER_PROFILE_NOT_FOUND",
                "Provider profile not found", "The provider profile was not found.");
    }
}
