package com.servicehub.api.availability;

import com.servicehub.api.common.pagination.PageResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("!local")
class AvailabilityController {
    private final AvailabilityManagement management;
    private final AvailabilityCalculator calculator;

    AvailabilityController(AvailabilityManagement management, AvailabilityCalculator calculator) {
        this.management = management;
        this.calculator = calculator;
    }

    @GetMapping("/api/services/{id}/availability")
    AvailabilityDtos.Slots slots(@PathVariable UUID id,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return calculator.slots(id, from, to);
    }

    @GetMapping("/api/provider/availability")
    @SecurityRequirement(name = "bearerAuth")
    AvailabilityDtos.Schedule own(@AuthenticationPrincipal Jwt jwt) {
        return management.own(UUID.fromString(jwt.getSubject()));
    }

    @PutMapping("/api/provider/availability")
    @SecurityRequirement(name = "bearerAuth")
    AvailabilityDtos.Schedule replace(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody AvailabilityDtos.ScheduleRequest request) {
        return management.replace(UUID.fromString(jwt.getSubject()), request);
    }

    @GetMapping("/api/provider/availability/exceptions")
    @SecurityRequirement(name = "bearerAuth")
    PageResponse<AvailabilityDtos.ExceptionView> exceptions(@AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) Instant from, @RequestParam(required = false) Instant to,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return management.exceptions(UUID.fromString(jwt.getSubject()), from, to, page, size);
    }

    @PostMapping("/api/provider/availability/exceptions")
    @ResponseStatus(HttpStatus.CREATED)
    @SecurityRequirement(name = "bearerAuth")
    AvailabilityDtos.ExceptionView create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody AvailabilityDtos.ExceptionRequest request) {
        return management.create(UUID.fromString(jwt.getSubject()), request);
    }

    @PutMapping("/api/provider/availability/exceptions/{id}")
    @SecurityRequirement(name = "bearerAuth")
    AvailabilityDtos.ExceptionView update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                                          @Valid @RequestBody AvailabilityDtos.ExceptionRequest request) {
        return management.update(UUID.fromString(jwt.getSubject()), id, request);
    }

    @DeleteMapping("/api/provider/availability/exceptions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @SecurityRequirement(name = "bearerAuth")
    void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        management.delete(UUID.fromString(jwt.getSubject()), id);
    }
}
