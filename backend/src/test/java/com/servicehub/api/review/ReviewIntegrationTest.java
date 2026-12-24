package com.servicehub.api.review;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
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
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class ReviewIntegrationTest extends PostgresIntegrationTestBase {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired PasswordEncoder passwords;
    @Autowired JwtEncoder encoder;
    @Autowired Reviews reviews;
    private final String marker = "phase8-" + UUID.randomUUID();
    private final List<UUID> accounts = new ArrayList<>();
    private final List<UUID> appointments = new ArrayList<>();
    private final UUID provider = UUID.randomUUID();
    private final UUID first = UUID.randomUUID();
    private final UUID second = UUID.randomUUID();
    private final UUID category = UUID.randomUUID();
    private Actor owner, other, business, admin, rival;

    private record Actor(UUID id, String token) {}

    @BeforeEach
    void setup() {
        var hash = passwords.encode(UUID.randomUUID().toString());
        owner = account("CUSTOMER",hash);
        other = account("CUSTOMER",hash);
        business = account("PROVIDER",hash);
        admin = account("ADMIN",hash);
        rival = account("PROVIDER",hash);
        jdbc.update("""
                INSERT INTO provider_profiles(id,user_id,business_name,description,city,service_location,status,created_at,updated_at)
                VALUES (?,?,?,'Disposable','Colombo','Colombo','ACTIVE',now(),now())
                """, provider,business.id,marker);
        jdbc.update("""
                INSERT INTO service_categories(id,name,description,slug,active,created_at,updated_at)
                VALUES (?,?,?, ?,true,now(),now())
                """,category,marker,marker,marker);
        for (UUID id : List.of(first,second)) {
            jdbc.update("""
                INSERT INTO services(id,provider_id,category_id,name,description,price,currency,duration_minutes,delivery_mode,
                   service_location,status,created_at,updated_at)
                VALUES (?,?,?,?,'Disposable',50,'LKR',60,'AT_PROVIDER','Colombo','ACTIVE',now(),now())
                """,id,provider,category,marker + " " + id);
        }
    }

    @AfterEach
    void clean() {
        for (UUID actor : accounts) jdbc.update("DELETE FROM admin_audit_events WHERE actor_id=?",actor);
        for (UUID id : appointments) {
            jdbc.update("DELETE FROM reviews WHERE booking_id=?",id);
            jdbc.update("DELETE FROM bookings WHERE id=?",id);
        }
        jdbc.update("DELETE FROM services WHERE provider_id=?",provider);
        jdbc.update("DELETE FROM provider_profiles WHERE id=?",provider);
        jdbc.update("DELETE FROM service_categories WHERE id=?",category);
        for (UUID actor : accounts) jdbc.update("DELETE FROM users WHERE id=?",actor);
    }

    @Test
    void checksBookingEligibilityRolesAndValidation() throws Exception {
        UUID completed = booking(owner,first,"COMPLETED",false);
        call(get("/api/customer/bookings/{id}/review",completed),owner).andExpect(status().isOk())
                .andExpect(jsonPath("$.eligible").value(true));
        call(get("/api/customer/bookings/{id}/review",completed),other).andExpect(status().isNotFound());
        call(create(completed,5),business).andExpect(status().isForbidden());
        call(create(completed,5),admin).andExpect(status().isForbidden());
        call(create(completed,5),other).andExpect(status().isNotFound());
        mvc.perform(create(completed,5)).andExpect(status().isUnauthorized());
        for (String state : List.of("PENDING","CONFIRMED","REJECTED","CANCELLED")) {
            UUID id = booking(owner,first,state,false);
            call(create(id,5),owner).andExpect(status().isConflict());
        }
        call(create(booking(owner,first,"COMPLETED",true),5),owner).andExpect(status().isConflict());
        call(create(completed,0),owner).andExpect(status().isBadRequest());
        call(create(completed,6),owner).andExpect(status().isBadRequest());
        call(body(post("/api/customer/bookings/{id}/review",completed), "{\"rating\":4.5,\"content\":\"Fraction\"}"),owner)
                .andExpect(status().isBadRequest());
        call(body(post("/api/customer/bookings/{id}/review",completed), "{\"rating\":4,\"content\":\"   \"}"),owner)
                .andExpect(status().isBadRequest());
        UUID review = id(call(create(completed,5),owner).andExpect(status().isCreated()).andReturn());
        call(get("/api/customer/reviews/{id}",review),other).andExpect(status().isNotFound());
        call(create(completed,5),owner).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("REVIEW_EXISTS"));
        jdbc.update("UPDATE users SET status='DISABLED' WHERE id=?",owner.id);
        call(get("/api/customer/reviews/{id}",review),owner).andExpect(status().isUnauthorized());
    }

    @Test
    void concurrentCreationWritesExactlyOneReview() throws Exception {
        UUID id = booking(owner,first,"COMPLETED",false);
        var start = new CountDownLatch(1);
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var a = pool.submit(() -> { start.await(); return call(create(id,4),owner).andReturn().getResponse().getStatus(); });
            var b = pool.submit(() -> { start.await(); return call(create(id,5),owner).andReturn().getResponse().getStatus(); });
            start.countDown();
            assertThat(List.of(a.get(10,TimeUnit.SECONDS),b.get(10,TimeUnit.SECONDS))).containsExactlyInAnyOrder(201,409);
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM reviews WHERE booking_id=?",Long.class,id)).isEqualTo(1);
    }

    @Test
    void aggregatesIndividualReviewsAndFiltersStableDiscoveryPages() throws Exception {
        call(create(booking(owner,first,"COMPLETED",false),5),owner).andExpect(status().isCreated());
        call(create(booking(other,first,"COMPLETED",false),2),other).andExpect(status().isCreated());
        call(create(booking(other,second,"COMPLETED",false),4),other).andExpect(status().isCreated());
        mvc.perform(get("/api/services/{id}/ratings",first)).andExpect(status().isOk())
                .andExpect(jsonPath("$.averageRating").value(3.5)).andExpect(jsonPath("$.reviewCount").value(2))
                .andExpect(jsonPath("$.two").value(1)).andExpect(jsonPath("$.five").value(1));
        mvc.perform(get("/api/providers/{id}/ratings",provider)).andExpect(status().isOk())
                .andExpect(jsonPath("$.averageRating").value(3.67)).andExpect(jsonPath("$.reviewCount").value(3));
        mvc.perform(get("/api/services").param("providerId",provider.toString()).param("minRating","4"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(second.toString())).andExpect(jsonPath("$.totalItems").value(1));
        mvc.perform(get("/api/services").param("providerId",provider.toString()).param("sort","rating").param("size","1").param("page","1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(first.toString()));
        mvc.perform(get("/api/services").param("providerId",provider.toString()).param("sort","reviewCount").param("size","1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(first.toString()));
        mvc.perform(get("/api/services/{id}/reviews",first).param("rating","5")).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1)).andExpect(jsonPath("$.items[0].bookingId").doesNotExist())
                .andExpect(jsonPath("$.items[0].customerId").doesNotExist()).andExpect(jsonPath("$.items[0].email").doesNotExist());
        call(get("/api/provider/reviews").param("serviceId",first.toString()),business).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(2));
        call(get("/api/provider/reviews").param("serviceId",first.toString()),rival).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));
        jdbc.update("UPDATE services SET status='ARCHIVED' WHERE id=?",second);
        mvc.perform(get("/api/providers/{id}/ratings",provider)).andExpect(status().isOk()).andExpect(jsonPath("$.reviewCount").value(2));
        mvc.perform(get("/api/services/{id}/reviews",second)).andExpect(status().isNotFound());
        jdbc.update("UPDATE provider_profiles SET admin_restricted=true WHERE id=?",provider);
        mvc.perform(get("/api/providers/{id}/reviews",provider)).andExpect(status().isNotFound());
        mvc.perform(get("/api/services/{id}/ratings",first)).andExpect(status().isNotFound());
    }

    @Test
    void preservesModerationAcrossEditsAndMakesWithdrawalTerminal() throws Exception {
        UUID appointment = booking(owner,first,"COMPLETED",false);
        UUID review = id(call(create(appointment,5),owner).andExpect(status().isCreated()).andReturn());
        call(decide(review,"HIDDEN",0),owner).andExpect(status().isForbidden());
        call(decide(review,"HIDDEN",0),admin).andExpect(status().isOk()).andExpect(jsonPath("$.review.status").value("HIDDEN"))
                .andExpect(jsonPath("$.history[0].reason").value("Controlled moderation"));
        call(body(patch("/api/customer/reviews/{id}",review), "{\"rating\":3,\"content\":\"Revision\",\"version\":0}"),owner)
                .andExpect(status().isConflict());
        call(body(patch("/api/customer/reviews/{id}",review),
                "{\"rating\":3,\"content\":\"<b>Plain text</b>\",\"version\":1,\"status\":\"PUBLISHED\"}"),owner)
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("HIDDEN"));
        mvc.perform(get("/api/services/{id}/ratings",first)).andExpect(status().isOk()).andExpect(jsonPath("$.reviewCount").value(0));
        call(decide(review,"PUBLISHED",2),admin).andExpect(status().isOk()).andExpect(jsonPath("$.history.length()").value(2));
        mvc.perform(get("/api/services/{id}/reviews",first)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].content").value("<b>Plain text</b>"));
        mvc.perform(get("/api/services/{id}/ratings",first)).andExpect(status().isOk()).andExpect(jsonPath("$.averageRating").value(3.0));
        call(body(patch("/api/customer/reviews/{id}/withdraw",review), "{\"version\":3}"),owner)
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("WITHDRAWN"));
        call(decide(review,"PUBLISHED",4),admin).andExpect(status().isConflict());
        call(create(appointment,4),owner).andExpect(status().isConflict());
        call(get("/api/customer/reviews").param("status","WITHDRAWN"),owner).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1));
        call(get("/api/admin/reviews").param("q","Plain text").param("status","WITHDRAWN"),admin)
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalItems").value(1));
    }

    @Test
    void rollsBackModerationIfAuditFailsAndRetainsMigrationHistory() throws Exception {
        UUID id = id(call(create(booking(owner,first,"COMPLETED",false),4),owner).andExpect(status().isCreated()).andReturn());
        assertThatThrownBy(() -> reviews.moderate(UUID.randomUUID(),id,
                new ReviewDtos.Decision(ReviewDtos.Moderation.HIDDEN,0,"Controlled rollback")))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThat(jdbc.queryForObject("SELECT status FROM reviews WHERE id=?",String.class,id)).isEqualTo("PUBLISHED");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE success AND version IN ('1','2','3','4','5','6')",
                Long.class)).isEqualTo(6);
    }

    private UUID booking(Actor customer, UUID service, String status, boolean future) {
        UUID id = UUID.randomUUID();
        appointments.add(id);
        Instant start = Instant.now().plusSeconds(future ? 7200 : -14400 - appointments.size() * 7200L);
        jdbc.update("""
                INSERT INTO bookings(id,customer_id,provider_id,service_id,starts_at,ends_at,status,pending_expires_at,
                            service_name,price,currency,duration_minutes,delivery_mode,customer_address,customer_notes,created_at,updated_at)
                VALUES (?,?,?,?,?,?,?,?,?,50,'LKR',60,'AT_PROVIDER','Private address','Private notes',now(),now())
                """,id,customer.id,provider,service,Timestamp.from(start),Timestamp.from(start.plusSeconds(3600)),status,
                "PENDING".equals(status) ? Timestamp.from(start.minusSeconds(900)) : null,marker);
        return id;
    }

    private Actor account(String role, String hash) {
        UUID id = UUID.randomUUID(), family = UUID.randomUUID();
        accounts.add(id);
        jdbc.update("INSERT INTO users(id,email,password_hash,display_name,role,status,created_at,updated_at) VALUES (?,?,?,?,?,'ACTIVE',now(),now())",
                id,id + "@example.test",hash,marker,role);
        jdbc.update("INSERT INTO refresh_token_families(id,user_id,created_at,expires_at) VALUES (?,?,now(),now()+interval '1 hour')",family,id);
        Instant now = Instant.now();
        var claims = JwtClaimsSet.builder().issuer("servicehub").audience(List.of("servicehub-api")).subject(id.toString())
                .issuedAt(now).expiresAt(now.plusSeconds(900)).id(UUID.randomUUID().toString()).claim("sid",family.toString())
                .claim("token_use","access").claim("role",role).build();
        return new Actor(id,encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(),claims)).getTokenValue());
    }

    private static MockHttpServletRequestBuilder create(UUID id, int rating) {
        return body(post("/api/customer/bookings/{id}/review",id), "{\"rating\":" + rating + ",\"title\":\"Fixture\",\"content\":\"Service feedback\"}");
    }

    private static MockHttpServletRequestBuilder decide(UUID id, String status, int version) {
        return body(patch("/api/admin/reviews/{id}/moderation",id), """
                {"status":"%s","version":%d,"reason":"Controlled moderation"}
                """.formatted(status,version));
    }

    private static MockHttpServletRequestBuilder body(MockHttpServletRequestBuilder request, String content) {
        return request.with(csrf().asHeader()).contentType(MediaType.APPLICATION_JSON).content(content);
    }

    private ResultActions call(MockHttpServletRequestBuilder request, Actor actor) throws Exception {
        return mvc.perform(request.header("Authorization","Bearer " + actor.token));
    }

    private static UUID id(MvcResult result) throws Exception {
        return UUID.fromString(JsonPath.read(result.getResponse().getContentAsString(),"$.id"));
    }
}
