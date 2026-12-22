package com.servicehub.api.auth;

import com.servicehub.api.user.UserAccounts.Account;
import com.servicehub.api.user.UserAccounts;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.core.*;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;

@Configuration
@Profile("!local")
class JwtConfiguration {

    static final String ISSUER = "servicehub";
    static final String AUDIENCE = "servicehub-api";
    static final Duration ACCESS_LIFETIME = Duration.ofMinutes(15);

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    SecretKey jwtKey(@Value("${JWT_SIGNING_KEY}") String encoded) {
        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(encoded);
        } catch (IllegalArgumentException ex) {
            throw new IllegalStateException("JWT_SIGNING_KEY must be Base64 encoded");
        }
        if (bytes.length < 32) {
            throw new IllegalStateException("JWT_SIGNING_KEY must contain at least 32 random bytes");
        }
        return new SecretKeySpec(bytes, "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey key) {
        return NimbusJwtEncoder.withSecretKey(key).algorithm(MacAlgorithm.HS256).build();
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKey key, Clock clock, UserAccounts users, RefreshTokenStore sessions) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        OAuth2TokenValidator<Jwt> claims = jwt -> {
            Instant now = clock.instant();
            if (jwt.getExpiresAt() == null || !jwt.getExpiresAt().isAfter(now)
                    || jwt.getIssuedAt() == null || jwt.getIssuedAt().isAfter(now)
                    || jwt.getExpiresAt().isAfter(jwt.getIssuedAt().plus(ACCESS_LIFETIME))
                    || jwt.getAudience() == null || !jwt.getAudience().contains(AUDIENCE)
                    || !"access".equals(jwt.getClaimAsString("token_use"))) {
                return invalid();
            }
            try {
                UUID userId = UUID.fromString(jwt.getSubject());
                UUID family = UUID.fromString(jwt.getClaimAsString("sid"));
                return users.findById(userId)
                        .filter(Account::active)
                        .filter(user -> user.role().name().equals(jwt.getClaimAsString("role")))
                        .filter(user -> sessions.active(family, userId, now))
                        .map(user -> OAuth2TokenValidatorResult.success()).orElseGet(JwtConfiguration::invalid);
            } catch (IllegalArgumentException | NullPointerException ex) {
                return invalid();
            }
        };
        JwtTimestampValidator timestamps = new JwtTimestampValidator(Duration.ZERO);
        timestamps.setClock(clock);
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                timestamps, new JwtIssuerValidator(ISSUER), claims));
        return decoder;
    }

    static String issue(JwtEncoder encoder, Account user, UUID family, Instant now) {
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(ISSUER).audience(List.of(AUDIENCE)).subject(user.id().toString())
                .issuedAt(now).expiresAt(now.plus(ACCESS_LIFETIME)).id(UUID.randomUUID().toString())
                .claim("sid", family.toString()).claim("role", user.role().name())
                .claim("token_use", "access").build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }

    private static OAuth2TokenValidatorResult invalid() {
        return OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "Invalid access token", null));
    }
}
