package com.servicehub.api.booking;

import com.servicehub.api.common.pagination.PageResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/provider/bookings")
@SecurityRequirement(name = "bearerAuth")
@Profile("!local")
class ProviderBookingController {
    private final BookingService bookings;

    ProviderBookingController(BookingService bookings) {
        this.bookings = bookings;
    }

    @GetMapping
    PageResponse<BookingDtos.BookingView> list(@AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) BookingDtos.Status status,
            @RequestParam(required = false) Instant from, @RequestParam(required = false) Instant to,
            @RequestParam(defaultValue = "false") boolean upcoming,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "startsAt") String sort, @RequestParam(defaultValue = "asc") String direction) {
        return bookings.providerList(UUID.fromString(jwt.getSubject()),
                new BookingDtos.Filters(status, from, to, upcoming, page, size, sort, direction));
    }

    @GetMapping("/{id}")
    BookingDtos.Detail detail(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return bookings.providerDetail(UUID.fromString(jwt.getSubject()), id);
    }

    @PatchMapping("/{id}/confirm")
    BookingDtos.Detail confirm(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return bookings.changeProvider(UUID.fromString(jwt.getSubject()), id, BookingDtos.Status.CONFIRMED, null);
    }

    @PatchMapping("/{id}/reject")
    BookingDtos.Detail reject(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                              @Valid @RequestBody BookingDtos.ReasonRequest request) {
        return bookings.changeProvider(UUID.fromString(jwt.getSubject()), id, BookingDtos.Status.REJECTED, request.reason());
    }

    @PatchMapping("/{id}/complete")
    BookingDtos.Detail complete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return bookings.changeProvider(UUID.fromString(jwt.getSubject()), id, BookingDtos.Status.COMPLETED, null);
    }

    @PatchMapping("/{id}/cancel")
    BookingDtos.Detail cancel(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                              @Valid @RequestBody BookingDtos.ReasonRequest request) {
        return bookings.changeProvider(UUID.fromString(jwt.getSubject()), id, BookingDtos.Status.CANCELLED, request.reason());
    }
}
