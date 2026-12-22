package com.servicehub.api.auth;

import com.servicehub.api.common.error.ApiException;
import com.servicehub.api.user.Role;
import com.servicehub.api.user.UserAccounts.Account;
import com.servicehub.api.user.UserAccounts;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("!local")
class AuthService {
    private static final Duration REFRESH_LIFETIME = Duration.ofDays(7);
    private final UserAccounts users;
    private final RefreshTokenStore sessions;
    private final LoginThrottle throttle;
    private final JwtEncoder jwt;
    private final Clock clock;

    record Session(AuthDtos.TokenResponse response, String refreshToken, Instant expiresAt) {
        @Override public String toString() { return "Session[redacted]"; }
    }

    AuthService(UserAccounts users, RefreshTokenStore sessions, LoginThrottle throttle,
                JwtEncoder jwt, Clock clock) {
        this.users = users;
        this.sessions = sessions;
        this.throttle = throttle;
        this.jwt = jwt;
        this.clock = clock;
    }

    @Transactional
    public AuthDtos.UserProfile register(AuthDtos.RegisterRequest request) {
        checkPasswordBytes(request.password());
        try {
            Account user = users.create(normalizeEmail(request.email()), request.password(),
                    request.displayName().strip(), Role.valueOf(request.role().name()));
            return AuthDtos.UserProfile.from(user);
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_EXISTS", "Email already registered",
                    "An account with this email already exists.");
        }
    }

    @Transactional
    public Session login(AuthDtos.LoginRequest request, String address) {
        String email = normalizeEmail(request.email());
        throttle.check(email, address);
        checkPasswordBytes(request.password());
        Account user = users.authenticate(email, request.password()).orElseThrow(AuthService::unauthorized);
        Instant now = clock.instant();
        UUID family = UUID.randomUUID();
        Instant expires = now.plus(REFRESH_LIFETIME);
        sessions.create(family, user.id(), now, expires);
        return issue(user, family, expires, now);
    }

    @Transactional(noRollbackFor = ApiException.class)
    public Session refresh(String rawToken) {
        String hash = refreshHash(rawToken);
        RefreshTokenStore.Family family = sessions.lockFamily(hash).orElseThrow(AuthService::unauthorized);
        Instant now = clock.instant();
        if (family.revoked() || !family.expiresAt().isAfter(now)) {
            throw unauthorized();
        }
        if (!sessions.consume(hash, now)) {
            sessions.revoke(family.id(), now);
            throw unauthorized();
        }
        Account user = users.findById(family.userId()).filter(Account::active).orElse(null);
        if (user == null) {
            sessions.revoke(family.id(), now);
            throw unauthorized();
        }
        return issue(user, family.id(), family.expiresAt(), now);
    }

    @Transactional
    public void logout(String rawToken) {
        if (rawToken != null && rawToken.matches("[A-Za-z0-9_-]{43}")) {
            sessions.lockFamily(TokenSecrets.hash(rawToken))
                    .ifPresent(family -> sessions.revoke(family.id(), clock.instant()));
        }
    }

    public AuthDtos.UserProfile me(UUID id) {
        return users.findById(id).filter(Account::active).map(AuthDtos.UserProfile::from)
                .orElseThrow(AuthService::unauthorized);
    }

    private Session issue(Account user, UUID family, Instant expires, Instant now) {
        String refresh = TokenSecrets.generate();
        sessions.insert(TokenSecrets.hash(refresh), family, now);
        String access = JwtConfiguration.issue(jwt, user, family, now);
        return new Session(new AuthDtos.TokenResponse(access, "Bearer",
                JwtConfiguration.ACCESS_LIFETIME.toSeconds(), AuthDtos.UserProfile.from(user)), refresh, expires);
    }

    private static String refreshHash(String token) {
        if (token == null || !token.matches("[A-Za-z0-9_-]{43}")) {
            throw unauthorized();
        }
        return TokenSecrets.hash(token);
    }

    private static String normalizeEmail(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    private static void checkPasswordBytes(String password) {
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PASSWORD", "Invalid password",
                    "Password must contain at most 72 UTF-8 bytes.");
        }
    }

    private static ApiException unauthorized() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS",
                "Authentication failed", "The credentials or session are invalid.");
    }
}
