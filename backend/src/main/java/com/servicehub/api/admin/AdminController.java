package com.servicehub.api.admin;

import com.servicehub.api.common.pagination.PageResponse;
import com.servicehub.api.user.Role;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin")
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Platform administration")
@Profile("!local")
class AdminController {
    private final AdminDirectory directory;
    private final AdminReporting reporting;

    AdminController(AdminDirectory directory, AdminReporting reporting) {
        this.directory = directory;
        this.reporting = reporting;
    }

    @GetMapping("/dashboard")
    @Operation(summary = "Read platform-wide counts and recent administrative actions")
    AdminDtos.Overview dashboard() { return reporting.overview(); }

    @GetMapping("/audit")
    @Operation(summary = "Read the latest 20 administrative audit records")
    List<AdminDtos.Audit> audit() { return reporting.activity(); }

    @GetMapping("/analytics")
    @Operation(summary = "Read aggregate distributions and daily trends for up to 90 UTC dates")
    AdminDtos.Analytics analytics(@RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to) {
        return reporting.analytics(from, to);
    }

    @GetMapping("/users")
    PageResponse<AdminDtos.User> users(@RequestParam(required = false) String q, @RequestParam(required = false) Role role,
            @RequestParam(required = false) AdminDtos.AccountStatus status,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "createdAt") String sort, @RequestParam(defaultValue = "desc") String direction) {
        return directory.users(q, role, status, new AdminDirectory.Page(page, size, sort, direction));
    }

    @GetMapping("/users/{id}")
    AdminDtos.User user(@PathVariable UUID id) { return directory.user(id); }

    @PatchMapping("/users/{id}/status")
    @Operation(summary = "Change a customer or provider account status and revoke sessions on disablement")
    AdminDtos.User changeUser(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                            @Valid @RequestBody AdminDtos.AccountChange request) {
        return directory.changeUser(UUID.fromString(jwt.getSubject()), id, request);
    }

    @GetMapping("/providers")
    PageResponse<AdminDtos.Provider> providers(@RequestParam(required = false) String q,
            @RequestParam(required = false) AdminDtos.ProfileStatus status, @RequestParam(required = false) Boolean restricted,
            @RequestParam(required = false) Boolean visible,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "createdAt") String sort, @RequestParam(defaultValue = "desc") String direction) {
        return directory.providers(q, status, restricted, visible, new AdminDirectory.Page(page, size, sort, direction));
    }

    @GetMapping("/providers/{id}")
    AdminDtos.ProviderDetail provider(@PathVariable UUID id) { return directory.provider(id); }

    @PatchMapping("/providers/{id}/restriction")
    @Operation(summary = "Set a provider catalog restriction without changing existing appointments")
    AdminDtos.ProviderDetail restrictProvider(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                                              @Valid @RequestBody AdminDtos.Restriction request) {
        return directory.restrictProvider(UUID.fromString(jwt.getSubject()), id, request);
    }

    @GetMapping("/services")
    PageResponse<AdminDtos.Service> services(@RequestParam(required = false) String q,
            @RequestParam(required = false) UUID providerId, @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false) AdminDtos.ServiceStatus status,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "createdAt") String sort, @RequestParam(defaultValue = "desc") String direction) {
        return directory.services(q, providerId, categoryId, status, new AdminDirectory.Page(page, size, sort, direction));
    }

    @GetMapping("/services/{id}")
    AdminDtos.Service service(@PathVariable UUID id) { return directory.service(id); }

    @GetMapping("/bookings/monitor")
    @Operation(summary = "List appointments without private addresses, notes or internal request data")
    PageResponse<AdminDtos.Booking> bookings(@RequestParam(required = false) UUID reference,
            @RequestParam(required = false) UUID providerId, @RequestParam(required = false) UUID serviceId,
            @RequestParam(required = false) AdminDtos.BookingStatus status,
            @RequestParam(required = false) Instant from, @RequestParam(required = false) Instant to,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "startsAt") String sort, @RequestParam(defaultValue = "desc") String direction) {
        return directory.bookings(reference, providerId, serviceId, status, from, to, new AdminDirectory.Page(page, size, sort, direction));
    }

    @GetMapping("/bookings/{id}")
    @Operation(summary = "Read a redacted booking snapshot and up to 100 latest lifecycle events")
    AdminDtos.BookingDetail booking(@PathVariable UUID id) { return directory.booking(id); }
}
