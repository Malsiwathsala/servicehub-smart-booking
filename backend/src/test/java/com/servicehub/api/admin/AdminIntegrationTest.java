package com.servicehub.api.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import com.servicehub.api.support.PostgresIntegrationTestBase;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.http.MediaType;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class AdminIntegrationTest extends PostgresIntegrationTestBase {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired AdminDirectory directory;

    private final String marker = "phase7-" + UUID.randomUUID();
    private final List<Identity> identities = new ArrayList<>();
    private final List<UUID> categories = new ArrayList<>();

    private record Identity(UUID id, String email, String password, String accessToken, Cookie refresh) {}
    private record Catalog(UUID provider, UUID service, String profileBody) {}

    @AfterEach
    void cleanup() throws Exception {
        for (var user : identities) {
            jdbc.update("DELETE FROM admin_audit_events WHERE actor_id=?", user.id);
            jdbc.update("DELETE FROM bookings WHERE customer_id=? OR provider_id IN (SELECT id FROM provider_profiles WHERE user_id=?)",
                    user.id, user.id);
            jdbc.update("DELETE FROM services WHERE provider_id IN (SELECT id FROM provider_profiles WHERE user_id=?)", user.id);
            jdbc.update("DELETE FROM provider_profiles WHERE user_id=?", user.id);
        }
        for (UUID category : categories) jdbc.update("DELETE FROM service_categories WHERE id=?", category);
        for (var user : identities) {
            jdbc.update("DELETE FROM users WHERE id=?", user.id);
            jdbc.update("DELETE FROM login_attempts WHERE bucket_key=?", "email:" + hash(user.email));
        }
        jdbc.update("DELETE FROM login_attempts WHERE bucket_key=?", "ip:" + hash(marker));
    }

    @Test
    void enforcesRolesAndAllowsBoundedDirectoryQueriesWithoutSecrets() throws Exception {
        var admin = identity("ADMIN");
        var customer = identity("CUSTOMER");
        var provider = identity("PROVIDER");
        mvc.perform(get("/api/admin/dashboard")).andExpect(status().isUnauthorized());
        secure(get("/api/admin/users"), customer).andExpect(status().isForbidden());
        secure(get("/api/admin/services"), provider).andExpect(status().isForbidden());
        secure(json(patch("/api/admin/users/{id}/status", customer.id), "{\"status\":\"DISABLED\",\"reason\":\"Test\"}"),
                provider).andExpect(status().isForbidden());
        secure(get("/api/admin/users").param("q", marker).param("role", "CUSTOMER").param("size", "1"), admin)
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(customer.id.toString()))
                .andExpect(jsonPath("$.items[0].email").value(customer.email))
                .andExpect(jsonPath("$.items[0].passwordHash").doesNotExist());
        secure(get("/api/admin/users").param("q", marker).param("size", "1").param("page", "2"), admin)
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(3)).andExpect(jsonPath("$.items.length()").value(1));
        secure(get("/api/admin/users").param("q", "%_"), admin)
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(0));
        secure(get("/api/admin/users").param("size", "101"), admin).andExpect(status().isBadRequest());
        secure(get("/api/admin/users").param("sort", "unrecognized"), admin).andExpect(status().isBadRequest());
        secure(get("/api/admin/users/{id}", UUID.randomUUID()), admin).andExpect(status().isNotFound());
    }

    @Test
    void disablesSessionsPermanentlyAndProtectsAdministratorAccounts() throws Exception {
        var admin = identity("ADMIN");
        var customer = identity("CUSTOMER");
        var anotherAdmin = identity("ADMIN");
        change(admin, admin, "DISABLED").andExpect(status().isForbidden());
        change(admin, anotherAdmin, "DISABLED").andExpect(status().isForbidden());
        secure(json(patch("/api/admin/users/{id}/status", customer.id), "{\"status\":\"DISABLED\",\"reason\":\" \"}"), admin)
                .andExpect(status().isBadRequest());
        secure(json(patch("/api/admin/users/{id}/status", customer.id),
                "{\"status\":\"DISABLED\",\"reason\":\"Controlled test\",\"role\":\"ADMIN\"}"), admin)
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("CUSTOMER")).andExpect(jsonPath("$.status").value("DISABLED"));
        change(admin, customer, "DISABLED").andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM admin_audit_events WHERE actor_id=? AND target_id=?", Long.class,
                admin.id, customer.id)).isEqualTo(1);
        secure(get("/api/auth/me"), customer).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/refresh").with(csrf().asHeader()).cookie(customer.refresh)).andExpect(status().isUnauthorized());
        login(customer.email, customer.password).andExpect(status().isUnauthorized());
        change(admin, customer, "ACTIVE").andExpect(status().isOk());
        secure(get("/api/auth/me"), customer).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/refresh").with(csrf().asHeader()).cookie(customer.refresh)).andExpect(status().isUnauthorized());
        login(customer.email, customer.password).andExpect(status().isOk());
    }

    @Test
    void rollsBackAccountAndSessionChangesIfAuditCannotBeWritten() throws Exception {
        var customer = identity("CUSTOMER");
        assertThatThrownBy(() -> directory.changeUser(UUID.randomUUID(), customer.id,
                new AdminDtos.AccountChange(AdminDtos.AccountStatus.DISABLED, "Controlled rollback")))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThat(jdbc.queryForObject("SELECT status FROM users WHERE id=?", String.class, customer.id)).isEqualTo("ACTIVE");
        secure(get("/api/auth/me"), customer).andExpect(status().isOk());
    }

    @Test
    void providerRestrictionSurvivesProviderEditsAndCannotBeBypassed() throws Exception {
        var admin = identity("ADMIN");
        var provider = identity("PROVIDER");
        var catalog = catalog(admin, provider);
        secure(get("/api/admin/providers").param("q", marker).param("status", "ACTIVE"), admin)
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(catalog.provider.toString()));
        secure(get("/api/admin/services").param("providerId", catalog.provider.toString()).param("status", "ACTIVE"), admin)
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].publiclyVisible").value(true));
        secure(json(patch("/api/admin/providers/{id}/restriction", catalog.provider),
                "{\"restricted\":true,\"reason\":\"Controlled test\"}"), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.restricted").value(true)).andExpect(jsonPath("$.services").value(1));
        secure(json(put("/api/provider/profile"), catalog.profileBody), provider).andExpect(status().isOk());
        mvc.perform(get("/api/providers/{id}", catalog.provider)).andExpect(status().isNotFound());
        mvc.perform(get("/api/services/{id}", catalog.service)).andExpect(status().isNotFound());
        var today = LocalDate.now(ZoneOffset.UTC).toString();
        mvc.perform(get("/api/services/{id}/availability", catalog.service).param("from", today).param("to", today))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/services").param("providerId", catalog.provider.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(0));
        secure(get("/api/provider/bookings"), provider).andExpect(status().isOk());
        secure(get("/api/admin/services/{id}", catalog.service), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.publiclyVisible").value(false));
        secure(json(patch("/api/admin/providers/{id}/restriction", catalog.provider),
                "{\"restricted\":false,\"reason\":\"Controlled test restored\"}"), admin).andExpect(status().isOk());
        mvc.perform(get("/api/services/{id}", catalog.service)).andExpect(status().isOk());
    }

    @Test
    void monitorsRedactedBookingsAndReportsDatabaseTotalsAndUtcAnalytics() throws Exception {
        var admin = identity("ADMIN");
        var provider = identity("PROVIDER");
        var customer = identity("CUSTOMER");
        var catalog = catalog(admin, provider);
        var id = UUID.randomUUID();
        var now = Timestamp.from(Instant.now());
        var end = Timestamp.from(now.toInstant().plusSeconds(3600));
        jdbc.update("""
                INSERT INTO bookings(id,customer_id,provider_id,service_id,starts_at,ends_at,status,service_name,price,
                    currency,duration_minutes,delivery_mode,customer_address,customer_notes,created_at,updated_at)
                VALUES (?,?,?,?,?,?,'COMPLETED','Historical fixture',321.50,'LKR',60,'AT_PROVIDER','Private address','Private notes',?,?)
                """, id, customer.id, catalog.provider, catalog.service, now, end, now, now);
        jdbc.update("""
                INSERT INTO booking_events(booking_id,event_type,actor_id,actor_role,new_status,starts_at,ends_at,
                    service_name,price,currency,duration_minutes,delivery_mode,reason,occurred_at)
                VALUES (?,'STATUS_CHANGED',?,'PROVIDER','COMPLETED',?,?,'Historical fixture',321.50,'LKR',60,'AT_PROVIDER','Private reason',?)
                """, id, provider.id, now, end, now);
        secure(get("/api/admin/bookings/monitor").param("reference", id.toString()).param("providerId", catalog.provider.toString()), admin)
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].serviceName").value("Historical fixture"))
                .andExpect(jsonPath("$.items[0].customerAddress").doesNotExist());
        secure(get("/api/admin/bookings/{id}", id), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.id").value(id.toString())).andExpect(jsonPath("$.booking.customerNotes").doesNotExist())
                .andExpect(jsonPath("$.events[0].newStatus").value("COMPLETED")).andExpect(jsonPath("$.events[0].reason").doesNotExist());
        secure(get("/api/admin/bookings").param("status", "COMPLETED"), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[?(@.id == '" + id + "')].customerAddress").value(org.hamcrest.Matchers.contains(org.hamcrest.Matchers.nullValue())));
        secure(get("/api/admin/dashboard"), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.users").value(jdbc.queryForObject("SELECT count(*) FROM users", Integer.class)))
                .andExpect(jsonPath("$.appointments").value(jdbc.queryForObject("SELECT count(*) FROM bookings", Integer.class)))
                .andExpect(jsonPath("$.activity[0].action").value("CREATE"));
        var today = LocalDate.ofInstant(now.toInstant(), ZoneOffset.UTC).toString();
        var completedValue = jdbc.queryForObject("""
                SELECT sum(price) FROM bookings WHERE status='COMPLETED' AND currency='LKR'
                    AND (created_at AT TIME ZONE 'UTC')::date=CAST(? AS date)
                """, java.math.BigDecimal.class, today);
        secure(get("/api/admin/analytics").param("from", today).param("to", today), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.trends[0].day").value(today))
                .andExpect(jsonPath("$.completedValues[?(@.currency == 'LKR')].bookingValue")
                        .value(org.hamcrest.Matchers.contains(completedValue.doubleValue())));
        secure(get("/api/admin/analytics").param("from", "2020-01-01"), admin).andExpect(status().isBadRequest());
    }

    @Test
    void categoryFilteringAuditsSuccessfulMutationsAndRollsBackDuplicateUpdates() throws Exception {
        var admin = identity("ADMIN");
        UUID first = category(admin, marker);
        UUID second = category(admin, marker + "-other");
        secure(json(put("/api/admin/categories/{id}", second), categoryBody(marker)), admin).andExpect(status().isConflict());
        secure(get("/api/admin/categories/{id}", second), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.slug").value(marker + "-other"));
        secure(json(patch("/api/admin/categories/{id}/status", first), "{\"active\":false}"), admin).andExpect(status().isOk());
        secure(get("/api/admin/categories").param("q", marker).param("active", "false"), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));
        secure(get("/api/admin/categories/by-slug/{slug}", marker), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM admin_audit_events WHERE actor_id=?", Long.class, admin.id)).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE success AND version IN ('1','2','3','4','5')",
                Long.class)).isEqualTo(5);
    }

    private Identity identity(String role) throws Exception {
        String email = UUID.randomUUID() + "@example.test", password = UUID.randomUUID().toString();
        var registered = mvc.perform(json(post("/api/auth/register"), """
                {"email":"%s","password":"%s","displayName":"%s","role":"%s"}
                """.formatted(email, password, marker, role.equals("ADMIN") ? "CUSTOMER" : role)))
                .andExpect(status().isCreated()).andReturn();
        var id = getId(registered);
        identities.add(new Identity(id, email, password, null, null));
        if (role.equals("ADMIN")) {
            jdbc.update("UPDATE users SET role='ADMIN' WHERE id=? AND email=?", id, email);
        }
        var logged = login(email, password).andExpect(status().isOk()).andReturn();
        return new Identity(id, email, password, JsonPath.read(logged.getResponse().getContentAsString(), "$.accessToken"),
                logged.getResponse().getCookie("servicehub_refresh"));
    }

    private Catalog catalog(Identity admin, Identity provider) throws Exception {
        UUID category = category(admin, marker);
        String body = """
                {"businessName":"%s","description":"Disposable test profile","city":"Colombo","serviceLocation":"Colombo","status":"ACTIVE"}
                """.formatted(marker);
        UUID profile = getId(secure(json(put("/api/provider/profile"), body), provider).andExpect(status().isOk()).andReturn());
        UUID service = getId(secure(json(post("/api/provider/services"), """
                {"name":"%s","description":"Disposable service","categoryId":"%s","price":321.50,"currency":"LKR",
                 "durationMinutes":60,"deliveryMode":"AT_PROVIDER","serviceLocation":"Colombo"}
                """.formatted(marker, category)), provider).andExpect(status().isCreated()).andReturn());
        secure(json(patch("/api/provider/services/{id}/status", service), "{\"status\":\"ACTIVE\"}"), provider).andExpect(status().isOk());
        return new Catalog(profile, service, body);
    }

    private UUID category(Identity admin, String slug) throws Exception {
        var id = getId(secure(json(post("/api/admin/categories"), categoryBody(slug)), admin).andExpect(status().isCreated()).andReturn());
        categories.add(id);
        return id;
    }

    private String categoryBody(String slug) {
        return """
                {"name":"%s","slug":"%s","description":"Disposable category"}
                """.formatted(slug, slug);
    }

    private ResultActions change(Identity actor, Identity target, String value) throws Exception {
        return secure(json(patch("/api/admin/users/{id}/status", target.id), """
                {"status":"%s","reason":"Controlled test"}
                """.formatted(value)), actor);
    }

    private ResultActions login(String email, String password) throws Exception {
        return mvc.perform(json(post("/api/auth/login").with(request -> { request.setRemoteAddr(marker); return request; }),
                """
                {"email":"%s","password":"%s"}
                """.formatted(email, password)));
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body) {
        return request.with(csrf().asHeader()).contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private ResultActions secure(MockHttpServletRequestBuilder request, Identity identity) throws Exception {
        return mvc.perform(request.header("Authorization", "Bearer " + identity.accessToken));
    }

    private static UUID getId(MvcResult result) throws Exception {
        return UUID.fromString(JsonPath.read(result.getResponse().getContentAsString(), "$.id"));
    }

    private static String hash(String value) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
    }
}
