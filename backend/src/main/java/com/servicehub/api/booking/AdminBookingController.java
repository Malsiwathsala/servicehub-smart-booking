package com.servicehub.api.booking;

import com.servicehub.api.common.pagination.PageResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import java.time.Instant;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@SecurityRequirement(name = "bearerAuth")
@Profile("!local")
class AdminBookingController {
    private final BookingService bookings;

    AdminBookingController(BookingService bookings) {
        this.bookings = bookings;
    }

    @GetMapping("/api/admin/bookings")
    PageResponse<BookingDtos.BookingView> list(@AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) BookingDtos.Status status,
            @RequestParam(required = false) Instant from, @RequestParam(required = false) Instant to,
            @RequestParam(defaultValue = "false") boolean upcoming,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "startsAt") String sort, @RequestParam(defaultValue = "desc") String direction) {
        return bookings.adminList(UUID.fromString(jwt.getSubject()),
                new BookingDtos.Filters(status, from, to, upcoming, page, size, sort, direction));
    }
}
