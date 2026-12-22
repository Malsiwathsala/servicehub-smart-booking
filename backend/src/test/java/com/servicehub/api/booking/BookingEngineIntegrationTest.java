package com.servicehub.api.booking;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import com.jayway.jsonpath.JsonPath;
import com.servicehub.api.support.PostgresIntegrationTestBase;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.*;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@TestPropertySource(properties = "app.booking.expiry-sweep-ms=3600000")
class BookingEngineIntegrationTest extends PostgresIntegrationTestBase {
    private static final Instant BASE = Instant.parse("2030-01-06T00:00:00Z");
    private static final Instant FIRST = Instant.parse("2030-01-07T03:30:00Z");
    private static final String MONDAY = "2030-01-07";
    private static final String REASON = "{\"reason\":\"Schedule changed\"}";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired JwtEncoder encoder;
    @Autowired PasswordEncoder passwords;
    @Autowired MutableClock clock;
    @Autowired PlatformTransactionManager transactions;
    @Autowired BookingExpirySchedule expiry;

    private record Account(UUID id, UUID family, String role) {}
    private Account customer, otherCustomer, provider, otherProvider, admin;
    private UUID profile, otherProfile, category, service, secondService;

    @BeforeEach
    void setup() {
        clock.set(BASE);
        String hash = passwords.encode(UUID.randomUUID().toString());
        customer = account("CUSTOMER", hash);
        otherCustomer = account("CUSTOMER", hash);
        provider = account("PROVIDER", hash);
        otherProvider = account("PROVIDER", hash);
        admin = account("ADMIN", hash);
        profile = profile(provider);
        otherProfile = profile(otherProvider);
        category = UUID.randomUUID();
        jdbc.update("INSERT INTO service_categories(id,name,description,slug,active,created_at,updated_at) VALUES (?,?,?, ?,true,?,?)",
                category, "Fixture", "Fixture", "booking-" + category, time(BASE), time(BASE));
        service = service(profile, 60);
        secondService = service(profile, 30);
    }

    @AfterEach
    void cleanup() {
        if (profile != null) {
            jdbc.update("DELETE FROM bookings WHERE provider_id IN (?,?)", profile, otherProfile);
            jdbc.update("DELETE FROM services WHERE provider_id IN (?,?)", profile, otherProfile);
            jdbc.update("DELETE FROM provider_profiles WHERE id IN (?,?)", profile, otherProfile);
        }
        if (category != null) jdbc.update("DELETE FROM service_categories WHERE id=?", category);
        for (Account account : new Account[]{customer, otherCustomer, provider, otherProvider, admin}) {
            if (account != null) jdbc.update("DELETE FROM users WHERE id=?", account.id());
        }
        clock.set(BASE);
    }

    @Test
    void weeklyHoursBreaksExceptionsAndOwnership() throws Exception {
        secured(get("/api/provider/availability"), provider).andExpect(status().isOk())
                .andExpect(jsonPath("$.timeZone").value("Asia/Colombo")).andExpect(jsonPath("$.periods").isEmpty());
        schedule(provider, "Asia/Colombo", """
                {"dayOfWeek":"MONDAY","startTime":"09:00","endTime":"12:00"},
                {"dayOfWeek":"MONDAY","startTime":"13:00","endTime":"15:00"}
                """).andExpect(status().isOk()).andExpect(jsonPath("$.periods.length()").value(2));
        schedule(provider, "Asia/Colombo", """
                {"dayOfWeek":"MONDAY","startTime":"09:00","endTime":"12:00"},
                {"dayOfWeek":"MONDAY","startTime":"11:00","endTime":"14:00"}
                """).andExpect(status().isBadRequest());
        schedule(provider, "Asia/Colombo", period("MONDAY", "12:00", "09:00")).andExpect(status().isBadRequest());
        schedule(provider, "Invalid/Zone", period("MONDAY", "09:00", "12:00")).andExpect(status().isBadRequest());
        slots(service, MONDAY, MONDAY).andExpect(status().isOk())
                .andExpect(jsonPath("$.slots.length()").value(14))
                .andExpect(jsonPath("$.slots[0].startsAt").value(FIRST.toString()));
        slots(service, "2030-01-08", "2030-01-08").andExpect(jsonPath("$.slots").isEmpty());
        UUID exception = id(secured(post("/api/provider/availability/exceptions").contentType(MediaType.APPLICATION_JSON)
                .content(exception(FIRST, FIRST.plusSeconds(3600))), provider).andExpect(status().isCreated()), "$.id");
        slots(service, MONDAY, MONDAY).andExpect(jsonPath("$.slots[0].startsAt").value(FIRST.plusSeconds(3600).toString()));
        secured(post("/api/provider/availability/exceptions").contentType(MediaType.APPLICATION_JSON)
                .content(exception(FIRST.plusSeconds(1800), FIRST.plusSeconds(7200))), provider).andExpect(status().isBadRequest());
        secured(post("/api/provider/availability/exceptions").contentType(MediaType.APPLICATION_JSON)
                .content(exception(FIRST, FIRST)), provider).andExpect(status().isBadRequest());
        secured(get("/api/provider/availability/exceptions"), provider).andExpect(jsonPath("$.totalItems").value(1));
        secured(put("/api/provider/availability/exceptions/{id}", exception).contentType(MediaType.APPLICATION_JSON)
                .content(exception(FIRST, FIRST.plusSeconds(7200))), otherProvider).andExpect(status().isNotFound());
        secured(put("/api/provider/availability/exceptions/{id}", exception).contentType(MediaType.APPLICATION_JSON)
                .content(exception(FIRST, FIRST.plusSeconds(7200))), provider).andExpect(status().isOk());
        secured(delete("/api/provider/availability/exceptions/{id}", exception), otherProvider).andExpect(status().isNotFound());
        secured(delete("/api/provider/availability/exceptions/{id}", exception), provider).andExpect(status().isNoContent());
        UUID holiday = id(secured(post("/api/provider/availability/exceptions").contentType(MediaType.APPLICATION_JSON)
                .content(exception(Instant.parse("2030-01-06T18:30:00Z"), Instant.parse("2030-01-07T18:30:00Z"))), provider)
                .andExpect(status().isCreated()), "$.id");
        slots(service, MONDAY, MONDAY).andExpect(jsonPath("$.slots").isEmpty());
        secured(delete("/api/provider/availability/exceptions/{id}", holiday), provider).andExpect(status().isNoContent());
        secured(get("/api/provider/availability"), otherProvider).andExpect(jsonPath("$.periods").isEmpty());
        schedule(provider, "Asia/Colombo", "").andExpect(status().isOk());
        slots(service, MONDAY, MONDAY).andExpect(jsonPath("$.slots").isEmpty());
    }

    @Test
    void timeZonesMidnightAndDaylightSavingTransitions() throws Exception {
        schedule(provider, "Asia/Colombo", period("MONDAY", "23:00", "24:00")).andExpect(status().isOk());
        slots(service, MONDAY, MONDAY).andExpect(jsonPath("$.slots.length()").value(1))
                .andExpect(jsonPath("$.slots[0].startsAt").value("2030-01-07T17:30:00Z"))
                .andExpect(jsonPath("$.slots[0].endsAt").value("2030-01-07T18:30:00Z"));
        schedule(provider, "America/New_York", period("SUNDAY", "01:00", "04:00")).andExpect(status().isOk());
        // March 10, 2030: 02:00-03:00 local time does not exist.
        slots(service, "2030-03-10", "2030-03-10").andExpect(status().isOk())
                .andExpect(jsonPath("$.slots.length()").value(5))
                .andExpect(jsonPath("$.slots[0].startsAt").value("2030-03-10T06:00:00Z"));
        // November 3, 2030: 01:00-02:00 occurs twice, yielding distinct UTC slots.
        slots(service, "2030-11-03", "2030-11-03").andExpect(status().isOk())
                .andExpect(jsonPath("$.slots.length()").value(13))
                .andExpect(jsonPath("$.slots[0].startsAt").value("2030-11-03T05:00:00Z"));
        slots(service, MONDAY, "2030-03-01").andExpect(status().isBadRequest());
        mvc.perform(get("/api/services/{id}/availability", service)).andExpect(status().isBadRequest());
    }

    @Test
    void createsConfirmsCompletesAndKeepsSnapshotsAndHistory() throws Exception {
        openMonday();
        UUID booking = create(customer, service, FIRST, "key-" + UUID.randomUUID());
        secured(get("/api/customer/bookings/{id}", booking), customer).andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.status").value("PENDING"))
                .andExpect(jsonPath("$.booking.price").value(100))
                .andExpect(jsonPath("$.booking.durationMinutes").value(60))
                .andExpect(jsonPath("$.events[0].eventType").value("CREATED"));
        secured(get("/api/provider/bookings").param("upcoming", "true"), provider)
                .andExpect(jsonPath("$.totalItems").value(1));
        providerAction(provider, booking, "confirm", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.status").value("CONFIRMED"));
        providerAction(provider, booking, "confirm", null).andExpect(status().isConflict());
        providerAction(provider, booking, "complete", null).andExpect(status().isConflict());
        jdbc.update("UPDATE services SET price=250,duration_minutes=90,name='Changed',status='ARCHIVED' WHERE id=?", service);
        clock.set(FIRST.plusSeconds(3600));
        providerAction(provider, booking, "complete", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.status").value("COMPLETED"))
                .andExpect(jsonPath("$.booking.price").value(100))
                .andExpect(jsonPath("$.booking.durationMinutes").value(60))
                .andExpect(jsonPath("$.booking.serviceName").value("Fixture service"))
                .andExpect(jsonPath("$.events.length()").value(3))
                .andExpect(jsonPath("$.events[2].actorRole").value("PROVIDER"));
        customerAction(customer, booking, "cancel", REASON).andExpect(status().isConflict());
    }

    @Test
    void rejectsCancelsAndReleasesCapacity() throws Exception {
        openMonday();
        UUID first = create(customer, service, FIRST, null);
        providerAction(provider, first, "reject", REASON).andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.status").value("REJECTED"));
        UUID second = create(customer, service, FIRST, null);
        customerAction(customer, second, "cancel", REASON).andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.status").value("CANCELLED"));
        UUID third = create(customer, service, FIRST, null);
        providerAction(provider, third, "confirm", null).andExpect(status().isOk());
        providerAction(provider, third, "cancel", REASON).andExpect(status().isOk());
        create(otherCustomer, service, FIRST, null);
        providerAction(provider, third, "complete", null).andExpect(status().isConflict());
    }

    @Test
    void reschedulesAtomicallyRepricesAndRequiresConfirmation() throws Exception {
        openMonday();
        UUID original = create(customer, service, FIRST, null);
        providerAction(provider, original, "confirm", null).andExpect(status().isOk());
        UUID occupied = create(otherCustomer, secondService, FIRST.plusSeconds(7200), null);
        jdbc.update("UPDATE services SET price=175,duration_minutes=90 WHERE id=?", service);
        customerAction(customer, original, "reschedule", reschedule(FIRST.plusSeconds(7200))).andExpect(status().isConflict());
        secured(get("/api/customer/bookings/{id}", original), customer).andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.startsAt").value(FIRST.toString()))
                .andExpect(jsonPath("$.booking.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.booking.price").value(100))
                .andExpect(jsonPath("$.events.length()").value(2));
        customerAction(otherCustomer, occupied, "cancel", REASON).andExpect(status().isOk());
        customerAction(customer, original, "reschedule", reschedule(FIRST.plusSeconds(7200))).andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.status").value("PENDING"))
                .andExpect(jsonPath("$.booking.price").value(175))
                .andExpect(jsonPath("$.booking.durationMinutes").value(90))
                .andExpect(jsonPath("$.events[0].price").value(100))
                .andExpect(jsonPath("$.events[2].eventType").value("RESCHEDULED"));
        create(otherCustomer, secondService, FIRST, null);
    }

    @Test
    void expiresPendingAndRecordsSystemEvent() throws Exception {
        openMonday();
        UUID original = create(customer, service, FIRST, null);
        clock.set(BASE.plusSeconds(31 * 60));
        slots(service, MONDAY, MONDAY).andExpect(jsonPath("$.slots[0].startsAt").value(FIRST.toString()));
        expiry.sweep();
        secured(get("/api/customer/bookings/{id}", original), customer).andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.status").value("CANCELLED"))
                .andExpect(jsonPath("$.events[1].eventType").value("EXPIRED"))
                .andExpect(jsonPath("$.events[1].actorRole").value("SYSTEM"));
        expiry.sweep();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_events WHERE booking_id=?", Long.class, original)).isEqualTo(2);
        create(otherCustomer, service, FIRST, null);
    }

    @Test
    void bookingCreationExpiresOverdueReservationWithoutWaitingForSweep() throws Exception {
        openMonday();
        UUID original = create(customer, service, FIRST, null);
        clock.set(BASE.plusSeconds(31 * 60));
        create(otherCustomer, service, FIRST, null);
        secured(get("/api/customer/bookings/{id}", original), customer).andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.status").value("CANCELLED"))
                .andExpect(jsonPath("$.events[1].eventType").value("EXPIRED"));
    }

    @Test
    void validatesServiceEligibilityAndPastOrMisalignedAppointments() throws Exception {
        openMonday();
        clock.set(FIRST);
        createRequest(customer, service, FIRST, null).andExpect(status().isConflict());
        createRequest(customer, service, FIRST.plusSeconds(60), null).andExpect(status().isConflict());
        slots(service, MONDAY, MONDAY).andExpect(jsonPath("$.slots[0].startsAt").value(FIRST.plusSeconds(900).toString()));
        jdbc.update("UPDATE services SET status='INACTIVE' WHERE id=?", service);
        createRequest(customer, service, FIRST.plusSeconds(900), null).andExpect(status().isNotFound());
        slots(service, MONDAY, MONDAY).andExpect(status().isNotFound());
        jdbc.update("UPDATE services SET status='ACTIVE' WHERE id=?", service);
        jdbc.update("UPDATE service_categories SET active=false WHERE id=?", category);
        slots(service, MONDAY, MONDAY).andExpect(status().isNotFound());
        jdbc.update("UPDATE service_categories SET active=true WHERE id=?", category);
        jdbc.update("UPDATE provider_profiles SET status='INACTIVE' WHERE id=?", profile);
        createRequest(customer, service, FIRST.plusSeconds(900), null).andExpect(status().isNotFound());
    }

    @Test
    void protectsOwnershipRoleAndPublicPrivacy() throws Exception {
        openMonday();
        UUID booking = create(customer, service, FIRST, null);
        secured(get("/api/customer/bookings/{id}", booking), otherCustomer).andExpect(status().isNotFound());
        customerAction(otherCustomer, booking, "cancel", REASON).andExpect(status().isNotFound());
        customerAction(otherCustomer, booking, "reschedule", reschedule(FIRST.plusSeconds(3600))).andExpect(status().isNotFound());
        secured(get("/api/provider/bookings/{id}", booking), otherProvider).andExpect(status().isNotFound());
        providerAction(otherProvider, booking, "confirm", null).andExpect(status().isNotFound());
        secured(get("/api/admin/bookings"), customer).andExpect(status().isForbidden());
        secured(get("/api/provider/availability"), customer).andExpect(status().isForbidden());
        secured(get("/api/customer/bookings"), provider).andExpect(status().isForbidden());
        mvc.perform(get("/api/customer/bookings")).andExpect(status().isUnauthorized());
        secured(get("/api/admin/bookings").param("status", "PENDING").param("from", FIRST.toString())
                .param("size", "10").param("sort", "createdAt"), admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[?(@.id == '" + booking + "')]").isNotEmpty());
        secured(get("/api/customer/bookings").param("size", "101"), customer).andExpect(status().isBadRequest());
        secured(get("/api/customer/bookings").param("sort", "starts_at;DROP TABLE bookings"), customer).andExpect(status().isBadRequest());
        slots(service, MONDAY, MONDAY).andExpect(jsonPath("$.slots[0].customerId").doesNotExist())
                .andExpect(jsonPath("$.slots[0].customerAddress").doesNotExist());
    }

    @Test
    void rejectsAvailabilityChangesConflictingWithConfirmedBookings() throws Exception {
        openMonday();
        UUID booking = create(customer, service, FIRST, null);
        providerAction(provider, booking, "confirm", null).andExpect(status().isOk());
        schedule(provider, "Asia/Colombo", period("MONDAY", "10:00", "18:00")).andExpect(status().isConflict());
        secured(post("/api/provider/availability/exceptions").contentType(MediaType.APPLICATION_JSON)
                .content(exception(FIRST, FIRST.plusSeconds(3600))), provider).andExpect(status().isConflict());
        UUID laterException = id(secured(post("/api/provider/availability/exceptions").contentType(MediaType.APPLICATION_JSON)
                .content(exception(FIRST.plusSeconds(7200), FIRST.plusSeconds(10800))), provider)
                .andExpect(status().isCreated()), "$.id");
        secured(put("/api/provider/availability/exceptions/{id}", laterException).contentType(MediaType.APPLICATION_JSON)
                .content(exception(FIRST, FIRST.plusSeconds(3600))), provider).andExpect(status().isConflict());
        secured(get("/api/provider/availability"), provider).andExpect(jsonPath("$.periods[0].startTime").value("09:00"));
        secured(get("/api/customer/bookings/{id}", booking), customer).andExpect(jsonPath("$.booking.status").value("CONFIRMED"));
    }

    @Test
    void idempotentRetriesDoNotCreateAnotherReservation() throws Exception {
        openMonday();
        String key = "retry-" + UUID.randomUUID();
        UUID first = create(customer, service, FIRST, key);
        assertThat(create(customer, service, FIRST, key)).isEqualTo(first);
        createRequest(customer, service, FIRST.plusSeconds(3600), key).andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bookings WHERE customer_id=?", Long.class, customer.id())).isEqualTo(1);
    }

    @Test
    void concurrentOverlapsAcrossServicesAndConsecutiveAppointments() throws Exception {
        openMonday();
        CountDownLatch start = new CountDownLatch(1);
        try (var workers = Executors.newFixedThreadPool(2)) {
            var a = workers.submit(() -> { start.await(); return createRequest(customer, service, FIRST, null).andReturn().getResponse().getStatus(); });
            var b = workers.submit(() -> { start.await(); return createRequest(otherCustomer, secondService, FIRST, null).andReturn().getResponse().getStatus(); });
            start.countDown();
            assertThat(List.of(a.get(20, TimeUnit.SECONDS), b.get(20, TimeUnit.SECONDS))).containsExactlyInAnyOrder(201, 409);
        }
        // Whatever duration won, this appointment begins exactly at its end.
        Instant end = jdbc.queryForObject("SELECT ends_at FROM bookings WHERE provider_id=?", Timestamp.class, profile).toInstant();
        create(otherCustomer, secondService, end, null);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bookings WHERE provider_id=?", Long.class, profile)).isEqualTo(2);
    }

    @Test
    void concurrentAvailabilityChangeAndBookingCannotBothSucceed() throws Exception {
        openMonday();
        CountDownLatch start = new CountDownLatch(1);
        try (var workers = Executors.newFixedThreadPool(2)) {
            var a = workers.submit(() -> { start.await(); return createRequest(customer, service, FIRST, null).andReturn().getResponse().getStatus(); });
            var b = workers.submit(() -> { start.await(); return schedule(provider, "Asia/Colombo", period("MONDAY", "10:00", "18:00")).andReturn().getResponse().getStatus(); });
            start.countDown();
            int bookingStatus = a.get(20, TimeUnit.SECONDS);
            int scheduleStatus = b.get(20, TimeUnit.SECONDS);
            assertThat((bookingStatus == 201 && scheduleStatus == 409) || (bookingStatus == 409 && scheduleStatus == 200)).isTrue();
        }
    }

    @Test
    void databaseExclusionConstraintBlocksIndependentConcurrentTransactions() throws Exception {
        TransactionTemplate tx = new TransactionTemplate(transactions);
        CountDownLatch inserted = new CountDownLatch(1);
        CountDownLatch attempting = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        try (var workers = Executors.newFixedThreadPool(2)) {
            var first = workers.submit(() -> tx.executeWithoutResult(status -> {
                rawInsert(customer, service, FIRST, 60);
                inserted.countDown();
                await(release);
            }));
            var second = workers.submit(() -> {
                await(inserted);
                return catchThrowable(() -> tx.executeWithoutResult(status -> {
                    attempting.countDown();
                    rawInsert(otherCustomer, secondService, FIRST.plusSeconds(900), 30);
                }));
            });
            try {
                assertThat(attempting.await(10, TimeUnit.SECONDS)).isTrue();
                Thread.sleep(200);
                assertThat(second.isDone()).isFalse();
            } finally {
                release.countDown();
            }
            first.get(20, TimeUnit.SECONDS);
            Throwable failure = second.get(20, TimeUnit.SECONDS);
            assertThat(failure).isInstanceOf(DataIntegrityViolationException.class);
            assertThat(sqlState(failure)).isEqualTo("23P01");
        }
        tx.executeWithoutResult(status -> rawInsert(otherCustomer, secondService, FIRST.plusSeconds(3600), 30));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bookings WHERE provider_id=?", Long.class, profile)).isEqualTo(2);
    }

    private void rawInsert(Account customer, UUID service, Instant start, int duration) {
        jdbc.update("""
                INSERT INTO bookings(id,customer_id,provider_id,service_id,starts_at,ends_at,status,service_name,
                    price,currency,duration_minutes,delivery_mode,created_at,updated_at)
                VALUES (?,?,?,?,?,?,'CONFIRMED','Fixture service',100,'LKR',?,'ON_SITE',?,?)
                """, UUID.randomUUID(), customer.id(), profile, service, time(start), time(start.plusSeconds(duration * 60L)),
                duration, time(BASE), time(BASE));
    }

    private static String sqlState(Throwable error) {
        for (Throwable cause = error; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql) return sql.getSQLState();
        }
        return null;
    }

    private static void await(CountDownLatch latch) {
        try {
            if (!latch.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Latch timed out");
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(ex);
        }
    }

    private Account account(String role, String hash) {
        UUID id = UUID.randomUUID(), family = UUID.randomUUID();
        jdbc.update("INSERT INTO users(id,email,password_hash,display_name,role,status,created_at,updated_at) VALUES (?,?,?,?,?,'ACTIVE',?,?)",
                id, id + "@example.test", hash, "Fixture", role, time(BASE), time(BASE));
        jdbc.update("INSERT INTO refresh_token_families(id,user_id,created_at,expires_at) VALUES (?,?,?,?)",
                family, id, time(BASE), time(BASE.plus(Duration.ofDays(365))));
        return new Account(id, family, role);
    }

    private UUID profile(Account account) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO provider_profiles(id,user_id,business_name,description,city,service_location,status,created_at,updated_at)
                VALUES (?,?,'Fixture','Fixture','Colombo','Colombo','ACTIVE',?,?)
                """, id, account.id(), time(BASE), time(BASE));
        return id;
    }

    private UUID service(UUID providerId, int duration) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO services(id,provider_id,category_id,name,description,price,currency,duration_minutes,
                    delivery_mode,service_location,status,created_at,updated_at)
                VALUES (?,?,?,'Fixture service','Fixture',100,'LKR',?,'ON_SITE','Colombo','ACTIVE',?,?)
                """, id, providerId, category, duration, time(BASE), time(BASE));
        return id;
    }

    private ResultActions secured(MockHttpServletRequestBuilder request, Account account) throws Exception {
        Instant now = clock.instant();
        JwtClaimsSet claims = JwtClaimsSet.builder().issuer("servicehub").audience(List.of("servicehub-api"))
                .subject(account.id().toString()).issuedAt(now).expiresAt(now.plusSeconds(900)).id(UUID.randomUUID().toString())
                .claim("sid", account.family().toString()).claim("role", account.role()).claim("token_use", "access").build();
        String token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
        return mvc.perform(request.header("Authorization", "Bearer " + token));
    }

    private ResultActions schedule(Account actor, String zone, String periods) throws Exception {
        return secured(put("/api/provider/availability").contentType(MediaType.APPLICATION_JSON)
                .content("{\"timeZone\":\"" + zone + "\",\"periods\":[" + periods + "]}"), actor);
    }

    private void openMonday() throws Exception {
        schedule(provider, "Asia/Colombo", period("MONDAY", "09:00", "18:00")).andExpect(status().isOk());
    }

    private static String period(String day, String start, String end) {
        return "{\"dayOfWeek\":\"" + day + "\",\"startTime\":\"" + start + "\",\"endTime\":\"" + end + "\"}";
    }

    private static String exception(Instant start, Instant end) {
        return "{\"startsAt\":\"" + start + "\",\"endsAt\":\"" + end + "\",\"reason\":\"Holiday\"}";
    }

    private ResultActions slots(UUID id, String from, String to) throws Exception {
        return mvc.perform(get("/api/services/{id}/availability", id).param("from", from).param("to", to));
    }

    private ResultActions createRequest(Account actor, UUID serviceId, Instant start, String key) throws Exception {
        var request = post("/api/customer/bookings").contentType(MediaType.APPLICATION_JSON)
                .content("{\"serviceId\":\"" + serviceId + "\",\"startsAt\":\"" + start + "\",\"customerAddress\":\"Test address\",\"customerNotes\":\"Test note\"}");
        if (key != null) request.header("Idempotency-Key", key);
        return secured(request, actor);
    }

    private UUID create(Account actor, UUID serviceId, Instant start, String key) throws Exception {
        return id(createRequest(actor, serviceId, start, key).andExpect(status().isCreated()), "$.booking.id");
    }

    private ResultActions customerAction(Account actor, UUID id, String action, String body) throws Exception {
        return secured(patch("/api/customer/bookings/{id}/" + action, id).contentType(MediaType.APPLICATION_JSON).content(body), actor);
    }

    private ResultActions providerAction(Account actor, UUID id, String action, String body) throws Exception {
        var request = patch("/api/provider/bookings/{id}/" + action, id);
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(body);
        return secured(request, actor);
    }

    private static String reschedule(Instant start) { return "{\"startsAt\":\"" + start + "\"}"; }

    private static UUID id(ResultActions response, String path) throws Exception {
        return UUID.fromString(JsonPath.read(response.andReturn().getResponse().getContentAsString(), path));
    }

    private static Timestamp time(Instant value) { return Timestamp.from(value); }

    @TestConfiguration
    static class TestClockConfiguration {
        @Bean @Primary MutableClock testClock() { return new MutableClock(); }
    }

    static final class MutableClock extends Clock {
        private final AtomicReference<Instant> now = new AtomicReference<>(BASE);
        void set(Instant value) { now.set(value); }
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return Clock.fixed(instant(), zone); }
        @Override public Instant instant() { return now.get(); }
    }
}
