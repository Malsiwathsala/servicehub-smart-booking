package com.servicehub.api.booking;

import com.servicehub.api.common.pagination.PageResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/customer/bookings")
@SecurityRequirement(name = "bearerAuth")
@Profile("!local")
class CustomerBookingController {
    private final BookingService bookings;

    CustomerBookingController(BookingService bookings) {
        this.bookings = bookings;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    BookingDtos.Detail create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody BookingDtos.CreateRequest request,
                              @RequestHeader(name = "Idempotency-Key", required = false) String key) {
        return bookings.create(UUID.fromString(jwt.getSubject()), request, key);
    }

    @GetMapping
    PageResponse<BookingDtos.BookingView> list(@AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) BookingDtos.Status status,
            @RequestParam(required = false) Instant from, @RequestParam(required = false) Instant to,
            @RequestParam(defaultValue = "false") boolean upcoming,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "startsAt") String sort, @RequestParam(defaultValue = "desc") String direction) {
        return bookings.customerList(UUID.fromString(jwt.getSubject()),
                new BookingDtos.Filters(status, from, to, upcoming, page, size, sort, direction));
    }

    @GetMapping("/{id}")
    BookingDtos.Detail detail(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return bookings.customerDetail(UUID.fromString(jwt.getSubject()), id);
    }

    @PatchMapping("/{id}/cancel")
    BookingDtos.Detail cancel(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                              @Valid @RequestBody BookingDtos.ReasonRequest request) {
        return bookings.cancelCustomer(UUID.fromString(jwt.getSubject()), id, request.reason());
    }

    @PatchMapping("/{id}/reschedule")
    BookingDtos.Detail reschedule(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                                  @Valid @RequestBody BookingDtos.RescheduleRequest request) {
        return bookings.reschedule(UUID.fromString(jwt.getSubject()), id, request);
    }
}
