package com.servicehub.api.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import com.servicehub.api.support.PostgresIntegrationTestBase;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class ServiceManagementIntegrationTest extends PostgresIntegrationTestBase {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired JwtEncoder encoder;
    @Autowired PasswordEncoder passwords;

    private record Account(UUID id, String token) {
        @Override public String toString() { return "Account[redacted]"; }
    }

    private final List<UUID> accounts = new ArrayList<>();
    private final List<UUID> categoryIds = new ArrayList<>();
    private final String unique = UUID.randomUUID().toString();
    private Account provider;
    private Account other;
    private Account admin;
    private Account customer;
    private UUID category;

    @BeforeEach
    void setup() throws Exception {
        String hash = passwords.encode(UUID.randomUUID().toString());
        provider = account("PROVIDER", hash);
        other = account("PROVIDER", hash);
        admin = account("ADMIN", hash);
        customer = account("CUSTOMER", hash);
        category = createCategory("test-" + unique);
    }

    @AfterEach
    void cleanup() {
        for (UUID account : accounts) {
            jdbc.update("DELETE FROM admin_audit_events WHERE actor_id=?", account);
            jdbc.update("DELETE FROM services WHERE provider_id IN (SELECT id FROM provider_profiles WHERE user_id=?)", account);
            jdbc.update("DELETE FROM provider_profiles WHERE user_id=?", account);
            jdbc.update("DELETE FROM users WHERE id=?", account);
        }
        for (UUID id : categoryIds) {
            jdbc.update("DELETE FROM service_categories WHERE id=?", id);
        }
    }

    @Test
    void createsAndUpdatesSingleProviderProfileWithSeparatePublicView() throws Exception {
        secured(get("/api/provider/profile"), provider).andExpect(status().isNotFound());
        UUID id = profile(provider, "ACTIVE", "Colombo");
        var updated = secured(put("/api/provider/profile").contentType(MediaType.APPLICATION_JSON)
                .content(profileBody("INACTIVE", "Kandy")), provider).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id.toString()))
                .andExpect(jsonPath("$.city").value("Kandy")).andReturn();
        assertThat(JsonPath.<String>read(updated.getResponse().getContentAsString(), "$.createdAt")).isNotBlank();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM provider_profiles WHERE user_id=?", Long.class, provider.id())).isEqualTo(1);
        mvc.perform(get("/api/providers/{id}", id)).andExpect(status().isNotFound());
        profile(provider, "ACTIVE", "Colombo");
        mvc.perform(get("/api/providers/{id}", id)).andExpect(status().isOk())
                .andExpect(jsonPath("$.businessName").value("Test Business"))
                .andExpect(jsonPath("$.userId").doesNotExist()).andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andExpect(jsonPath("$.publicEmail").value("public@example.test"));
    }

    @Test
    void concurrentProfileUpsertsPreserveOneRecord() throws Exception {
        try (var workers = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var first = workers.submit(() -> profile(provider, "ACTIVE", "Colombo"));
            var second = workers.submit(() -> profile(provider, "ACTIVE", "Kandy"));
            assertThat(first.get(20, java.util.concurrent.TimeUnit.SECONDS))
                    .isEqualTo(second.get(20, java.util.concurrent.TimeUnit.SECONDS));
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM provider_profiles WHERE user_id=?", Long.class, provider.id())).isEqualTo(1);
    }

    @Test
    void administratorManagesCategoriesAndPublicListExcludesInactive() throws Exception {
        secured(put("/api/admin/categories/{id}", category).contentType(MediaType.APPLICATION_JSON)
                .content(categoryBody("updated-" + unique)), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.slug").value("updated-" + unique));
        secured(post("/api/admin/categories").contentType(MediaType.APPLICATION_JSON)
                .content(categoryBody("updated-" + unique)), admin).andExpect(status().isConflict());
        categoryStatus(false);
        mvc.perform(get("/api/categories").param("size", "100")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[?(@.id == '" + category + "')]").isEmpty());
        secured(get("/api/admin/categories").param("size", "100"), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[?(@.id == '" + category + "')].active").value(org.hamcrest.Matchers.contains(false)));
        categoryStatus(true);
        mvc.perform(get("/api/categories").param("size", "100")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[?(@.id == '" + category + "')]").isNotEmpty());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM service_categories WHERE slug IN ('home-cleaning','beauty-and-wellness','vehicle-maintenance','electrical-services','plumbing','professional-consultations','it-and-technical-support')", Long.class)).isEqualTo(7);
    }

    @Test
    void createsUpdatesActivatesDeactivatesAndArchivesService() throws Exception {
        profile(provider, "ACTIVE", "Colombo");
        UUID id = create(provider, "Garden Service", "1250.50", 60);
        mvc.perform(get("/api/services/{id}", id)).andExpect(status().isNotFound());
        secured(put("/api/provider/services/{id}", id).contentType(MediaType.APPLICATION_JSON)
                .content(serviceBody(category, "Updated Service", "1300.00", 90)), provider)
                .andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Updated Service"))
                .andExpect(jsonPath("$.durationMinutes").value(90));
        serviceStatus(provider, id, "ACTIVE").andExpect(status().isOk());
        mvc.perform(get("/api/services/{id}", id)).andExpect(status().isOk())
                .andExpect(jsonPath("$.currency").value("LKR")).andExpect(jsonPath("$.price").value(1300.0))
                .andExpect(jsonPath("$.providerName").value("Test Business")).andExpect(jsonPath("$.userId").doesNotExist());
        serviceStatus(provider, id, "INACTIVE").andExpect(status().isOk());
        mvc.perform(get("/api/services/{id}", id)).andExpect(status().isNotFound());
        serviceStatus(provider, id, "ACTIVE").andExpect(status().isOk());
        secured(delete("/api/provider/services/{id}", id), provider).andExpect(status().isNoContent());
        secured(delete("/api/provider/services/{id}", id), provider).andExpect(status().isNoContent());
        secured(get("/api/provider/services/{id}", id), provider).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ARCHIVED"));
        serviceStatus(provider, id, "ACTIVE").andExpect(status().isConflict());
        secured(put("/api/provider/services/{id}", id).contentType(MediaType.APPLICATION_JSON)
                .content(serviceBody(category, "Changed", "1200", 30)), provider).andExpect(status().isConflict());
        mvc.perform(get("/api/services/{id}", id)).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM services WHERE id=?", Long.class, id)).isEqualTo(1);
    }

    @Test
    void isolatesOwnershipAndRolesForBearerAuthenticatedManagement() throws Exception {
        UUID owner = profile(provider, "ACTIVE", "Colombo");
        profile(other, "ACTIVE", "Kandy");
        UUID id = create(provider, "Owner Service", "100", 30);
        secured(get("/api/provider/services/{id}", id), other).andExpect(status().isNotFound());
        secured(put("/api/provider/services/{id}", id).contentType(MediaType.APPLICATION_JSON)
                .content(serviceBody(category, "Hijacked", "100", 30)), other).andExpect(status().isNotFound());
        serviceStatus(other, id, "ACTIVE").andExpect(status().isNotFound());
        secured(delete("/api/provider/services/{id}", id), other).andExpect(status().isNotFound());
        secured(get("/api/provider/services"), other).andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(0));
        secured(get("/api/provider/services"), provider).andExpect(status().isOk()).andExpect(jsonPath("$.items[0].providerId").value(owner.toString()));
        mvc.perform(get("/api/provider/services")).andExpect(status().isUnauthorized());
        secured(get("/api/provider/profile"), customer).andExpect(status().isForbidden());
        secured(get("/api/admin/categories"), provider).andExpect(status().isForbidden());
        secured(post("/api/admin/categories").contentType(MediaType.APPLICATION_JSON).content(categoryBody("forbidden")), customer)
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/provider/services/{id}", id).with(csrf().asHeader()))
                .andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/provider/services/{id}", id).header("Authorization", "Bearer " + provider.token()))
                .andExpect(status().isNoContent());
    }

    @Test
    void rejectsInvalidInputAndFilters() throws Exception {
        profile(provider, "ACTIVE", "Colombo");
        for (String price : List.of("-1", "0", "1.001", "10000000000")) {
            secured(post("/api/provider/services").contentType(MediaType.APPLICATION_JSON)
                    .content(serviceBody(category, "Service", price, 60)), provider).andExpect(status().isBadRequest());
        }
        for (int duration : List.of(0, 1441)) {
            secured(post("/api/provider/services").contentType(MediaType.APPLICATION_JSON)
                    .content(serviceBody(category, "Service", "100", duration)), provider).andExpect(status().isBadRequest());
        }
        secured(post("/api/provider/services").contentType(MediaType.APPLICATION_JSON)
                .content(serviceBody(UUID.randomUUID(), "Service", "100", 30)), provider).andExpect(status().isBadRequest());
        secured(post("/api/provider/services").contentType(MediaType.APPLICATION_JSON)
                .content(serviceBody(category, " ", "100", 30)), provider).andExpect(status().isBadRequest());
        secured(post("/api/provider/services").contentType(MediaType.APPLICATION_JSON)
                .content(serviceBody(category, "Service", "100", 30).replace("Colombo", " ")), provider).andExpect(status().isBadRequest());
        categoryStatus(false);
        secured(post("/api/provider/services").contentType(MediaType.APPLICATION_JSON)
                .content(serviceBody(category, "Service", "100", 30)), provider).andExpect(status().isBadRequest());
        mvc.perform(get("/api/services").param("size", "101")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/services").param("page", "-1")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/services").param("sort", "price;drop table services")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/services").param("minPrice", "30").param("maxPrice", "10")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/services").param("categoryId", "invalid")).andExpect(status().isBadRequest());
    }

    @Test
    void searchesFiltersAndSortsVisibleServicesWithStablePagination() throws Exception {
        UUID profileId = profile(provider, "ACTIVE", "Colombo");
        UUID cheap = create(provider, "Alpha " + unique, "100", 30);
        UUID expensive = create(provider, "Zulu " + unique, "200", 60);
        UUID hidden = create(provider, "Beta " + unique, "150", 45);
        serviceStatus(provider, cheap, "ACTIVE").andExpect(status().isOk());
        serviceStatus(provider, expensive, "ACTIVE").andExpect(status().isOk());
        mvc.perform(get("/api/services").param("providerId", profileId.toString()).param("q", unique.toUpperCase(java.util.Locale.ROOT))
                .param("categoryId", category.toString()).param("location", "colombo").param("currency", "LKR")
                .param("minPrice", "50").param("maxPrice", "200").param("sort", "price").param("direction", "asc").param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.totalPages").value(2)).andExpect(jsonPath("$.items[0].id").value(cheap.toString()));
        mvc.perform(get("/api/services").param("providerId", profileId.toString()).param("sort", "price")
                .param("direction", "asc").param("size", "1").param("page", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(expensive.toString()));
        mvc.perform(get("/api/services").param("providerId", profileId.toString()).param("q", "TEST DESCRIPTION")
                .param("sort", "name").param("direction", "desc"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(expensive.toString()));
        mvc.perform(get("/api/services").param("providerId", profileId.toString()).param("maxPrice", "150"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(cheap.toString()));
        mvc.perform(get("/api/services").param("providerId", profileId.toString()).param("sort", "createdAt")
                .param("direction", "desc")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(expensive.toString()));
        mvc.perform(get("/api/services").param("providerId", profileId.toString())
                .param("categoryId", UUID.randomUUID().toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(0));
        mvc.perform(get("/api/services").param("providerId", profileId.toString()).param("q", "%"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(0));
        mvc.perform(get("/api/services/{id}", hidden)).andExpect(status().isNotFound());
    }

    @Test
    void hidesInactiveCategoriesProfilesAndDisabledAccountsFromDiscovery() throws Exception {
        UUID profileId = profile(provider, "ACTIVE", "Colombo");
        UUID id = create(provider, "Service", "100", 60);
        serviceStatus(provider, id, "ACTIVE").andExpect(status().isOk());
        categoryStatus(false);
        hidden(id, profileId);
        categoryStatus(true);
        profile(provider, "INACTIVE", "Colombo");
        hidden(id, profileId);
        profile(provider, "ACTIVE", "Colombo");
        jdbc.update("UPDATE users SET status='DISABLED' WHERE id=?", provider.id());
        hidden(id, profileId);
        mvc.perform(get("/api/providers/{id}", profileId)).andExpect(status().isNotFound());
    }

    private void hidden(UUID id, UUID profileId) throws Exception {
        mvc.perform(get("/api/services/{id}", id)).andExpect(status().isNotFound());
        mvc.perform(get("/api/services").param("providerId", profileId.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(0));
    }

    private Account account(String role, String hash) {
        UUID id = UUID.randomUUID();
        UUID family = UUID.randomUUID();
        accounts.add(id);
        Instant now = Instant.now();
        jdbc.update("INSERT INTO users(id,email,password_hash,display_name,role,status,created_at,updated_at) VALUES (?,?,?,?,?,'ACTIVE',?,?)",
                id, id + "@example.test", hash, "Fixture", role, Timestamp.from(now), Timestamp.from(now));
        jdbc.update("INSERT INTO refresh_token_families(id,user_id,created_at,expires_at) VALUES (?,?,?,?)",
                family, id, Timestamp.from(now), Timestamp.from(now.plusSeconds(3600)));
        JwtClaimsSet claims = JwtClaimsSet.builder().issuer("servicehub").audience(List.of("servicehub-api"))
                .subject(id.toString()).issuedAt(now).expiresAt(now.plusSeconds(900)).id(UUID.randomUUID().toString())
                .claim("sid", family.toString()).claim("role", role).claim("token_use", "access").build();
        String token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
        return new Account(id, token);
    }

    private ResultActions secured(MockHttpServletRequestBuilder request, Account account) throws Exception {
        return mvc.perform(request.header("Authorization", "Bearer " + account.token()).with(csrf().asHeader()));
    }

    private UUID profile(Account account, String status, String city) throws Exception {
        return responseId(secured(put("/api/provider/profile").contentType(MediaType.APPLICATION_JSON)
                .content(profileBody(status, city)), account).andExpect(status().isOk()));
    }

    private String profileBody(String status, String city) {
        return """
                {"businessName":"Test Business","description":"Test profile","publicEmail":"public@example.test",
                "publicPhone":"0123456789","city":"%s","serviceLocation":"%s","status":"%s"}
                """.formatted(city, city, status);
    }

    private UUID createCategory(String slug) throws Exception {
        UUID id = responseId(secured(post("/api/admin/categories").contentType(MediaType.APPLICATION_JSON)
                .content(categoryBody(slug)), admin).andExpect(status().isCreated()));
        categoryIds.add(id);
        return id;
    }

    private String categoryBody(String slug) {
        return """
                {"name":"Test category","description":"Test category description","slug":"%s"}
                """.formatted(slug);
    }

    private UUID create(Account account, String name, String price, int duration) throws Exception {
        return responseId(secured(post("/api/provider/services").contentType(MediaType.APPLICATION_JSON)
                .content(serviceBody(category, name, price, duration)), account).andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("INACTIVE")));
    }

    private String serviceBody(UUID categoryId, String name, String price, int duration) {
        return """
                {"categoryId":"%s","name":"%s","description":"Test description","price":%s,
                "durationMinutes":%d,"deliveryMode":"ON_SITE","serviceLocation":"Colombo"}
                """.formatted(categoryId, name, price, duration);
    }

    private ResultActions serviceStatus(Account account, UUID id, String status) throws Exception {
        return secured(patch("/api/provider/services/{id}/status", id).contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\":\"" + status + "\"}"), account);
    }

    private void categoryStatus(boolean active) throws Exception {
        secured(patch("/api/admin/categories/{id}/status", category).contentType(MediaType.APPLICATION_JSON)
                .content("{\"active\":" + active + "}"), admin).andExpect(status().isOk());
    }

    private UUID responseId(ResultActions result) throws Exception {
        return UUID.fromString(JsonPath.read(result.andReturn().getResponse().getContentAsString(), "$.id"));
    }
}
