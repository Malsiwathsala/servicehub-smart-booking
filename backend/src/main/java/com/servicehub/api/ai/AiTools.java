package com.servicehub.api.ai;

import com.servicehub.api.availability.AvailabilityCalculator;
import com.servicehub.api.availability.AvailabilityDtos;
import com.servicehub.api.booking.BookingDtos;
import com.servicehub.api.booking.BookingService;
import com.servicehub.api.catalog.CatalogDtos.PublicService;
import com.servicehub.api.catalog.Categories;
import com.servicehub.api.catalog.ServiceDiscovery;
import com.servicehub.api.common.error.ApiException;
import com.servicehub.api.provider.ProviderProfiles;
import com.servicehub.api.review.Reviews;
import jakarta.validation.Validator;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.Clock;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.tool.function.FunctionToolCallback;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("!local")
class AiTools {
    private final ServiceDiscovery services;
    private final Categories categories;
    private final ProviderProfiles profiles;
    private final Reviews reviews;
    private final AvailabilityCalculator availability;
    private final BookingService bookings;
    private final AiActions actions;
    private final Validator validator;
    private final Clock clock;

    AiTools(ServiceDiscovery services, Categories categories, ProviderProfiles profiles, Reviews reviews,
            AvailabilityCalculator availability, BookingService bookings, AiActions actions, Validator validator, Clock clock) {
        this.services = services;
        this.categories = categories;
        this.profiles = profiles;
        this.reviews = reviews;
        this.availability = availability;
        this.bookings = bookings;
        this.actions = actions;
        this.validator = validator;
        this.clock = clock;
    }

    enum Sort { NEWEST, PRICE_ASC, PRICE_DESC, RATING, REVIEW_COUNT }
    record Search(@Size(max=100) String keywords, @Size(max=70) String category, @Size(max=100) String location,
                  @DecimalMin("0") @Digits(integer=10,fraction=2) BigDecimal minPrice,
                  @DecimalMin("0") @Digits(integer=10,fraction=2) BigDecimal maxPrice,
                  @Pattern(regexp="[A-Z]{3}") String currency, @DecimalMin("1") @DecimalMax("5")
                  @Digits(integer=1,fraction=2) BigDecimal minRating, UUID providerId, Sort sort, @Min(1) @Max(5) Integer limit) {}
    record ServiceInput(@NotNull UUID serviceId) {}
    record ProviderInput(@NotNull UUID providerId) {}
    record Comparison(@NotNull @Size(min=2,max=3) List<@NotNull UUID> serviceIds, LocalDate date) {}
    record Dates(@NotNull UUID serviceId, @NotNull LocalDate from, @NotNull LocalDate to) {}
    record BookingSearch(BookingDtos.Status status, Instant from, Instant to, Boolean upcoming) {}
    record BookingInput(@NotBlank @Size(max=10) String reference) {}
    record ProposalInput(@NotNull AiDtos.Action action, UUID serviceId, @Size(max=10) String bookingReference,
                         LocalDate date, Instant startsAt) {}
    record ServiceCard(UUID id, String name, String description, UUID providerId, String providerName, BigDecimal price,
                       String currency, int duration, String location, String delivery, BigDecimal rating, long reviewCount) {}
    record BookingSummary(String reference, String service, UUID serviceId, Instant start, Instant end, String status,
                          Instant pendingExpiresAt, boolean canRequestChange) {}
    record SlotOptions(UUID serviceId, String timeZone, List<AvailabilityDtos.Slot> slots, boolean more) {}
    record ProviderSummary(UUID id, String business, String city, String location, Object ratings, List<ServiceCard> services) {}
    record ComparisonRow(ServiceCard service, SlotOptions availability) {}
    record ToolError(String error) {}
    record ProposalNotice(String action, String message) {}

    Session session(UUID owner) { return new Session(owner); }

    final class Session {
        private final UUID owner;
        private final Map<String,UUID> references = new LinkedHashMap<>();
        private final List<AiDtos.Fact> facts = new ArrayList<>();
        private AiActions.Draft draft;

        Session(UUID owner) { this.owner = owner; }
        List<AiDtos.Fact> facts() { return List.copyOf(facts); }
        AiActions.Draft draft() { return draft; }
        List<ToolCallback> callbacks() {
            return List.of(
                    tool("searchServices","Search the public service catalog. Category may be a public category name or slug.",Search.class,this::search),
                    tool("getServiceDetails","Get a public service by ID.",ServiceInput.class,i -> fact("SERVICE",card(services.detail(i.serviceId())))),
                    tool("getProviderDetails","Get public provider details and ratings.",ProviderInput.class,this::provider),
                    tool("compareProviders","Compare up to three eligible services and optionally slots on a local date.",Comparison.class,this::compare),
                    tool("checkAvailability","Check real slots for a service in a date range of at most three days.",Dates.class,
                            i -> fact("AVAILABILITY",slots(i.serviceId(),i.from(),i.to()))),
                    tool("getMyBookings","List the customer's appointments with optional date and status filters.",BookingSearch.class,this::myBookings),
                    tool("getMyBookingDetails","Get one booking using a reference from getMyBookings in this turn.",BookingInput.class,
                            i -> fact("BOOKING",booking(i.reference(),bookings.customerSnapshot(owner,reference(i.reference())).booking(),true))),
                    tool("proposeAppointment","Prepare one proposal only. For creation or rescheduling supply an exact verified slot and its local date. For changes use a booking reference from this turn. Never takes address, notes or reason.",ProposalInput.class,this::propose));
        }

        private Object search(Search input) {
            UUID category = null;
            if (input.category() != null && !input.category().isBlank()) {
                var match = categories.active(0,100).items().stream()
                        .filter(c -> c.name().equalsIgnoreCase(input.category().strip())
                                || c.slug().equalsIgnoreCase(input.category().strip())).findFirst();
                if (match.isEmpty()) return new ToolError("UNKNOWN_CATEGORY");
                category = match.get().id();
            }
            var sort = input.sort() == null ? Sort.NEWEST : input.sort();
            String field = switch (sort) {
                case RATING -> "rating";
                case REVIEW_COUNT -> "reviewCount";
                case PRICE_ASC, PRICE_DESC -> "price";
                case NEWEST -> "createdAt";
            };
            return fact("SERVICES",services.browse(new ServiceDiscovery.Filters(input.keywords(),category,input.providerId(),
                    input.minPrice(),input.maxPrice(),input.location(),input.currency(),input.minRating()),
                    0,input.limit() == null ? 5 : input.limit(),field,sort == Sort.PRICE_ASC ? "asc" : "desc")
                    .items().stream().map(AiTools::card).toList());
        }

        private Object provider(ProviderInput input) {
            var profile = profiles.publicProfile(input.providerId());
            var results = services.browse(new ServiceDiscovery.Filters(null,null,input.providerId(),null,null,null,null,null),
                    0,4,"rating","desc");
            return fact("PROVIDER",new ProviderSummary(profile.id(),safe(profile.businessName(),150),safe(profile.city(),100),
                    safe(profile.serviceLocation(),200),reviews.publicSummary(profile.id(),true),results.items().stream().map(AiTools::card).toList()));
        }

        private Object compare(Comparison input) {
            return fact("COMPARISON",input.serviceIds().stream().distinct().map(id -> new ComparisonRow(card(services.detail(id)),
                    input.date() == null ? null : slots(id,input.date(),input.date()))).toList());
        }

        private Object myBookings(BookingSearch input) {
            return fact("BOOKINGS",bookings.customerSnapshotList(owner,new BookingDtos.Filters(input.status(),input.from(),input.to(),
                    Boolean.TRUE.equals(input.upcoming()),0,5,"startsAt","desc")).items().stream().map(row -> {
                        String ref = "B"+(references.size()+1);
                        references.put(ref,row.id());
                        return booking(ref,row,false);
                    }).toList());
        }

        private UUID reference(String reference) {
            UUID id = references.get(reference);
            if (id == null) throw AiErrors.missing();
            return id;
        }

        private Object propose(ProposalInput input) {
            if (draft != null) return new ToolError("ONE_PROPOSAL_PER_MESSAGE");
            if ((input.action() == AiDtos.Action.CREATE && (input.serviceId() == null || input.bookingReference() != null))
                    || (input.action() != AiDtos.Action.CREATE && input.bookingReference() == null)
                    || (input.action() == AiDtos.Action.CANCEL && (input.date() != null || input.startsAt() != null)))
                return new ToolError("INVALID_PROPOSAL");
            draft = actions.draft(owner,input.action(),input.serviceId(),
                    input.bookingReference() == null ? null : reference(input.bookingReference()),input.date(),input.startsAt());
            return new ProposalNotice(input.action().name(),"A proposal is ready. No appointment action has executed.");
        }

        private <T> ToolCallback tool(String name, String description, Class<T> type, Function<T,Object> task) {
            return FunctionToolCallback.builder(name,(T input) -> {
                if (input == null || !validator.validate(input).isEmpty()) return new ToolError("INVALID_ARGUMENTS");
                try {
                    return task.apply(input);
                } catch (ApiException | IllegalArgumentException ex) {
                    return new ToolError("PLATFORM_DATA_UNAVAILABLE");
                }
            }).description(description).inputType(type).build();
        }

        private Object fact(String type, Object data) {
            facts.add(new AiDtos.Fact(type,data));
            return data;
        }
    }

    private SlotOptions slots(UUID id, LocalDate from, LocalDate to) {
        if (ChronoUnit.DAYS.between(from,to) < 0 || ChronoUnit.DAYS.between(from,to) > 2)
            throw AiErrors.bad("Choose a range of at most three dates.");
        var result = availability.slots(id,from,to);
        return new SlotOptions(id,result.timeZone(),result.slots().stream().limit(10).toList(),result.slots().size() > 10);
    }

    private BookingSummary booking(String ref, BookingDtos.BookingView row, boolean details) {
        Instant now = clock.instant();
        return new BookingSummary(ref,safe(row.serviceName(),150),row.serviceId(),row.startsAt(),row.endsAt(),row.status().name(),
                row.pendingExpiresAt(),details && row.startsAt().isAfter(now) && (row.status() == BookingDtos.Status.CONFIRMED
                        || (row.status() == BookingDtos.Status.PENDING && row.pendingExpiresAt().isAfter(now))));
    }

    private static ServiceCard card(PublicService service) {
        return new ServiceCard(service.id(),safe(service.name(),150),safe(service.description(),300),service.providerId(),
                safe(service.providerName(),150),service.price(),service.currency(),service.durationMinutes(),safe(service.serviceLocation(),200),
                service.deliveryMode().name(),service.averageRating(),service.reviewCount());
    }

    private static String safe(String text, int limit) {
        return text == null ? null : text.substring(0,Math.min(text.length(),limit));
    }
}
