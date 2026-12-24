package com.servicehub.api.review;

import com.servicehub.api.common.pagination.PageResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
@Profile("!local")
@Tag(name = "Verified reviews")
class ReviewController {
    private final Reviews reviews;

    ReviewController(Reviews reviews) { this.reviews = reviews; }

    @GetMapping("/customer/bookings/{id}/review")
    @SecurityRequirement(name = "bearerAuth")
    ReviewDtos.Eligibility eligibility(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return reviews.eligibility(actor(jwt),id);
    }

    @PostMapping("/customer/bookings/{id}/review")
    @ResponseStatus(HttpStatus.CREATED)
    @SecurityRequirement(name = "bearerAuth")
    ReviewDtos.Owned create(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody ReviewDtos.Text input) {
        return reviews.create(actor(jwt),id,input);
    }

    @GetMapping("/customer/reviews")
    @SecurityRequirement(name = "bearerAuth")
    PageResponse<ReviewDtos.Owned> customer(@AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) ReviewDtos.Status status, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return reviews.customer(actor(jwt),new ReviewDtos.Filter(null,status,null,null,null,ReviewDtos.Order.NEWEST,page,size));
    }

    @GetMapping("/customer/reviews/{id}")
    @SecurityRequirement(name = "bearerAuth")
    ReviewDtos.Owned owned(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) { return reviews.owned(actor(jwt),id); }

    @PatchMapping("/customer/reviews/{id}")
    @SecurityRequirement(name = "bearerAuth")
    ReviewDtos.Owned edit(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody ReviewDtos.Text input) {
        return reviews.edit(actor(jwt),id,input);
    }

    @PatchMapping("/customer/reviews/{id}/withdraw")
    @SecurityRequirement(name = "bearerAuth")
    ReviewDtos.Owned withdraw(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody ReviewDtos.Version input) {
        return reviews.withdraw(actor(jwt),id,input.version());
    }

    @GetMapping("/{resource:services|providers}/{id}/reviews")
    PageResponse<ReviewDtos.PublicReview> browse(
            @PathVariable String resource, @PathVariable UUID id, @RequestParam(required = false) Integer rating,
            @RequestParam(defaultValue = "NEWEST") ReviewDtos.Order sort,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) {
        return reviews.publicList(id, resource.equals("providers"),new ReviewDtos.Filter(rating,null,null,null,null,sort,page,size));
    }

    @GetMapping("/{resource:services|providers}/{id}/ratings")
    ReviewDtos.Summary ratings(@PathVariable String resource, @PathVariable UUID id) {
        return reviews.publicSummary(id,resource.equals("providers"));
    }

    @GetMapping("/provider/reviews")
    @SecurityRequirement(name = "bearerAuth")
    PageResponse<ReviewDtos.Feedback> provider(@AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) Integer rating, @RequestParam(required = false) UUID serviceId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) {
        return reviews.provider(actor(jwt),new ReviewDtos.Filter(rating,null,serviceId,null,null,ReviewDtos.Order.NEWEST,page,size));
    }

    @GetMapping("/provider/reviews/summary")
    @SecurityRequirement(name = "bearerAuth")
    ReviewDtos.Summary providerSummary(@AuthenticationPrincipal Jwt jwt) { return reviews.providerSummary(actor(jwt)); }

    @GetMapping("/admin/reviews")
    @SecurityRequirement(name = "bearerAuth")
    PageResponse<ReviewDtos.Owned> admin(@RequestParam(required = false) Integer rating,
            @RequestParam(required = false) ReviewDtos.Status status, @RequestParam(required = false) UUID serviceId,
            @RequestParam(required = false) UUID providerId, @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) {
        return reviews.admin(new ReviewDtos.Filter(rating,status,serviceId,providerId,q,ReviewDtos.Order.NEWEST,page,size));
    }

    @GetMapping("/admin/reviews/{id}")
    @SecurityRequirement(name = "bearerAuth")
    ReviewDtos.ModerationDetail adminDetail(@PathVariable UUID id) { return reviews.adminDetail(id); }

    @PatchMapping("/admin/reviews/{id}/moderation")
    @SecurityRequirement(name = "bearerAuth")
    ReviewDtos.ModerationDetail moderate(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                                        @Valid @RequestBody ReviewDtos.Decision input) {
        return reviews.moderate(actor(jwt),id,input);
    }

    private static UUID actor(Jwt token) { return UUID.fromString(token.getSubject()); }
}
