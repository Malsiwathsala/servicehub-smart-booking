package com.servicehub.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import com.servicehub.api.support.PostgresIntegrationTestBase;
import com.servicehub.api.user.UserAccounts;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.context.annotation.Bean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.web.bind.annotation.*;

@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class AuthenticationIntegrationTest extends PostgresIntegrationTestBase {

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired PasswordEncoder passwords;
    @Autowired JwtEncoder encoder;
    @Autowired JwtDecoder decoder;
    @Autowired UserAccounts users;

    private final String id = UUID.randomUUID().toString();
    private final String email = id + "@example.test";
    private final String address = "test-" + id;
    private final String password = TokenSecrets.generate();

    @AfterEach
    void cleanup() {
        jdbc.update("DELETE FROM users WHERE email=?", email);
        jdbc.update("DELETE FROM login_attempts WHERE bucket_key IN (?,?)",
                "email:" + TokenSecrets.hash(email), "ip:" + TokenSecrets.hash(address));
    }

    @Test
    void registersCustomerRejectsDuplicateAndStoresBcryptHash() throws Exception {
        register("CUSTOMER").andExpect(status().isCreated())
                .andExpect(jsonPath("$.role").value("CUSTOMER"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());
        String hash = jdbc.queryForObject("SELECT password_hash FROM users WHERE email=?", String.class, email);
        assertThat(hash).startsWith("$2a$12$").isNotEqualTo(password);
        assertThat(passwords.matches(password, hash)).isTrue();
        send("/register", registration(email.toUpperCase(java.util.Locale.ROOT), "CUSTOMER"), null)
                .andExpect(status().isConflict());
    }

    @Test
    void registersProviderAndRejectsPublicAdmin() throws Exception {
        register("ADMIN").andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users WHERE email=?", Long.class, email)).isZero();
        register("PROVIDER").andExpect(status().isCreated()).andExpect(jsonPath("$.role").value("PROVIDER"));
    }

    @Test
    void validatesLoginAndCurrentUserAndRoles() throws Exception {
        register("CUSTOMER").andExpect(status().isCreated());
        send("/login", loginBody("wrong-password"), null).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        MvcResult result = login();
        String token = access(result);
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());
        mvc.perform(get("/api/customer/access").header("Authorization", "Bearer " + token)).andExpect(status().isOk());
        mvc.perform(get("/api/admin/access").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(get("/api/provider/access").header("Authorization", "Bearer " + token)).andExpect(status().isForbidden());
        mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer invalid"))
                .andExpect(status().isUnauthorized());
        assertThat(result.getResponse().getHeader("Set-Cookie")).contains("HttpOnly", "SameSite=Lax", "Path=/api/auth");
        assertThat(result.getResponse().getContentAsString()).doesNotContain("refreshToken", "passwordHash");
    }

    @Test
    void validatesProviderAndOperatorPromotedAdminRoles() throws Exception {
        register("PROVIDER").andExpect(status().isCreated());
        MvcResult original = login();
        String provider = access(original);
        mvc.perform(get("/api/provider/access").header("Authorization", "Bearer " + provider)).andExpect(status().isOk());
        mvc.perform(get("/api/admin/access").header("Authorization", "Bearer " + provider)).andExpect(status().isForbidden());
        jdbc.update("""
                WITH promoted AS (UPDATE users SET role='ADMIN', updated_at=now() WHERE email=? RETURNING id)
                UPDATE refresh_token_families SET revoked_at=now() WHERE user_id IN (SELECT id FROM promoted)
                AND revoked_at IS NULL
                """, email);
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + provider)).andExpect(status().isUnauthorized());
        send("/refresh", null, refreshCookie(original)).andExpect(status().isUnauthorized());
        String admin = access(login());
        mvc.perform(get("/api/admin/access").header("Authorization", "Bearer " + admin)).andExpect(status().isOk());
        mvc.perform(get("/api/provider/access").header("Authorization", "Bearer " + admin)).andExpect(status().isForbidden());
    }

    @Test
    void verifiesJwtExpirationAndSignature() throws Exception {
        register("CUSTOMER").andExpect(status().isCreated());
        String token = access(login());
        var decoded = decoder.decode(token);
        var user = users.findById(UUID.fromString(decoded.getSubject())).orElseThrow();
        String expired = JwtConfiguration.issue(encoder, user, UUID.fromString(decoded.getClaimAsString("sid")),
                Instant.now().minusSeconds(901));
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + expired)).andExpect(status().isUnauthorized());
        String tampered = token.substring(0, token.lastIndexOf('.') + 1) + "invalidsignature";
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + tampered)).andExpect(status().isUnauthorized());
    }

    @Test
    void rotatesRefreshTokenAndRevokesFamilyOnReplay() throws Exception {
        register("CUSTOMER").andExpect(status().isCreated());
        MvcResult initial = login();
        Cookie old = refreshCookie(initial);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM refresh_tokens WHERE token_hash=?", Long.class,
                TokenSecrets.hash(old.getValue()))).isEqualTo(1);
        MvcResult rotated = send("/refresh", null, old).andExpect(status().isOk()).andReturn();
        Cookie next = refreshCookie(rotated);
        assertThat(next.getValue()).isNotEqualTo(old.getValue());
        send("/refresh", null, old).andExpect(status().isUnauthorized());
        send("/refresh", null, next).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + access(rotated)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void logoutRevokesAndClearsCookieAndCsrfIsRequired() throws Exception {
        register("CUSTOMER").andExpect(status().isCreated());
        MvcResult initial = login();
        Cookie refresh = refreshCookie(initial);
        mvc.perform(post("/api/auth/logout").cookie(refresh)).andExpect(status().isForbidden());
        mvc.perform(post("/api/auth/logout").cookie(refresh).header("Authorization", "Bearer " + access(initial)))
                .andExpect(status().isForbidden());
        send("/logout", null, refresh).andExpect(status().isNoContent())
                .andExpect(header().string("Set-Cookie", org.hamcrest.Matchers.containsString("Max-Age=0")));
        send("/refresh", null, refresh).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + access(initial)))
                .andExpect(status().isUnauthorized());
        send("/logout", null, refresh).andExpect(status().isNoContent());
    }

    @Test
    void throttlesRepeatedLoginAttempts() throws Exception {
        register("CUSTOMER").andExpect(status().isCreated());
        for (int i = 0; i < 5; i++) {
            send("/login", loginBody("wrong-password"), null).andExpect(status().isUnauthorized());
        }
        send("/login", loginBody(password), null).andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("LOGIN_THROTTLED"));
    }

    @Test
    void serializesConcurrentRefreshAndRevokesOnReuse() throws Exception {
        register("CUSTOMER").andExpect(status().isCreated());
        Cookie original = refreshCookie(login());
        CountDownLatch start = new CountDownLatch(1);
        try (var workers = Executors.newFixedThreadPool(2)) {
            var first = workers.submit(() -> {
                start.await();
                return send("/refresh", null, original).andReturn();
            });
            var second = workers.submit(() -> {
                start.await();
                return send("/refresh", null, original).andReturn();
            });
            start.countDown();
            MvcResult a = first.get(20, TimeUnit.SECONDS);
            MvcResult b = second.get(20, TimeUnit.SECONDS);
            assertThat(java.util.List.of(a.getResponse().getStatus(), b.getResponse().getStatus()))
                    .containsExactlyInAnyOrder(200, 401);
            MvcResult success = a.getResponse().getStatus() == 200 ? a : b;
            send("/refresh", null, refreshCookie(success)).andExpect(status().isUnauthorized());
        }
    }

    @Test
    void rejectsExpiredRefreshAndDisabledAccount() throws Exception {
        send("/login", loginBody(password), null).andExpect(status().isUnauthorized());
        register("CUSTOMER").andExpect(status().isCreated());
        MvcResult initial = login();
        jdbc.update("UPDATE refresh_token_families SET expires_at=now()-interval '1 second' WHERE user_id=(SELECT id FROM users WHERE email=?)", email);
        send("/refresh", null, refreshCookie(initial)).andExpect(status().isUnauthorized());
        MvcResult active = login();
        jdbc.update("UPDATE users SET status='DISABLED', updated_at=now() WHERE email=?", email);
        send("/login", loginBody(password), null).andExpect(status().isUnauthorized());
        send("/refresh", null, refreshCookie(active)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + access(active)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void protectsRegistrationAndRestrictsCors() throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(registration(email, "CUSTOMER"))).andExpect(status().isForbidden());
        mvc.perform(options("/api/auth/login").header("Origin", "http://localhost:5173")
                .header("Access-Control-Request-Method", "POST")
                .header("Access-Control-Request-Headers", "Content-Type,X-XSRF-TOKEN"))
                .andExpect(status().isOk()).andExpect(header().string("Access-Control-Allow-Credentials", "true"));
        mvc.perform(options("/api/auth/login").header("Origin", "https://untrusted.example")
                .header("Access-Control-Request-Method", "POST")).andExpect(status().isForbidden());
    }

    private org.springframework.test.web.servlet.ResultActions register(String role) throws Exception {
        return send("/register", registration(email, role), null);
    }

    private String registration(String address, String role) {
        return """
                {"email":"%s","password":"%s","displayName":"Integration Test","role":"%s"}
                """.formatted(address, password, role);
    }

    private String loginBody(String secret) {
        return """
                {"email":"%s","password":"%s"}
                """.formatted(email, secret);
    }

    private MvcResult login() throws Exception {
        return send("/login", loginBody(password), null).andExpect(status().isOk()).andReturn();
    }

    private String access(MvcResult result) throws Exception {
        return JsonPath.read(result.getResponse().getContentAsString(), "$.accessToken");
    }

    private Cookie refreshCookie(MvcResult result) {
        return result.getResponse().getCookie("servicehub_refresh");
    }

    private org.springframework.test.web.servlet.ResultActions send(String path, String json, Cookie refresh) throws Exception {
        MvcResult csrf = mvc.perform(get("/api/auth/csrf")).andExpect(status().isOk()).andReturn();
        String token = JsonPath.read(csrf.getResponse().getContentAsString(), "$.token");
        MockHttpServletRequestBuilder request = post("/api/auth" + path)
                .cookie(csrf.getResponse().getCookie("XSRF-TOKEN"))
                .header("X-XSRF-TOKEN", token)
                .with(servletRequest -> { servletRequest.setRemoteAddr(address); return servletRequest; });
        if (refresh != null) request.cookie(refresh);
        if (json != null) request.contentType(MediaType.APPLICATION_JSON).content(json);
        return mvc.perform(request);
    }

    @TestConfiguration
    static class RoleTestConfiguration {
        @Bean RoleProbe roleProbe() { return new RoleProbe(); }
    }

    @RestController
    static class RoleProbe {
        @GetMapping({"/api/customer/access", "/api/provider/access", "/api/admin/access"})
        String access() { return "allowed"; }
    }
}
