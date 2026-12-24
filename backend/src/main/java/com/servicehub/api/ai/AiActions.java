package com.servicehub.api.ai;

import com.servicehub.api.availability.AvailabilityCalculator;
import com.servicehub.api.booking.BookingDtos;
import com.servicehub.api.booking.BookingService;
import com.servicehub.api.catalog.BookableServices;
import com.servicehub.api.provider.ProviderProfiles;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

@Service
@Profile("!local")
class AiActions {
    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final Clock clock;
    private final BookingService bookings;
    private final BookableServices catalog;
    private final AvailabilityCalculator availability;
    private final ProviderProfiles profiles;

    record Draft(AiDtos.Action type, UUID bookingId, UUID serviceId, Instant startsAt, AiDtos.Snapshot snapshot) {}

    AiActions(JdbcTemplate jdbc, JsonMapper json, Clock clock, BookingService bookings, BookableServices catalog,
              AvailabilityCalculator availability, ProviderProfiles profiles) {
        this.jdbc = jdbc;
        this.json = json;
        this.clock = clock;
        this.bookings = bookings;
        this.catalog = catalog;
        this.availability = availability;
        this.profiles = profiles;
    }

    Draft draft(UUID owner, AiDtos.Action action, UUID service, UUID booking, LocalDate date, Instant start) {
        BookingDtos.Detail current = action == AiDtos.Action.CREATE ? null : bookings.customerSnapshot(owner,booking);
        if (current != null) {
            checkChangeable(current.booking());
            service = current.booking().serviceId();
        }
        if (action == AiDtos.Action.CANCEL) {
            var row = current.booking();
            var terms = new AiDtos.Terms(row.serviceId(),row.providerId(),row.serviceName(),row.price(),row.currency(),
                    row.durationMinutes(),row.deliveryMode(),row.serviceLocation());
            return new Draft(action,booking,service,null,snapshot(terms,current,availability.timeZone(row.providerId())));
        }
        if (date == null || start == null) throw AiErrors.bad("Choose an exact available slot.");
        var slots = availability.slots(service,date,date);
        if (slots.slots().stream().noneMatch(slot -> slot.startsAt().equals(start)))
            throw AiErrors.conflict("The selected slot is unavailable.");
        return new Draft(action,booking,service,start,snapshot(AiDtos.Terms.from(catalog.visible(service)),current,slots.timeZone()));
    }

    private static AiDtos.Snapshot snapshot(AiDtos.Terms terms, BookingDtos.Detail current, String zone) {
        return new AiDtos.Snapshot(terms,current == null ? null : current.booking().startsAt(),
                current == null ? null : current.booking().status().name(),current == null ? null : lastEvent(current),zone);
    }

    UUID persistDraft(UUID conversation, Draft draft) {
        UUID id = UUID.randomUUID();
        Instant now = clock.instant();
        jdbc.update("""
                INSERT INTO ai_action_proposals(id,conversation_id,type,booking_id,service_id,starts_at,snapshot,created_at,expires_at)
                VALUES (?,?,?,?,?,?,CAST(? AS jsonb),?,?)
                """,id,conversation,draft.type().name(),draft.bookingId(),draft.serviceId(),
                draft.startsAt() == null ? null : AiHistory.time(draft.startsAt()),
                json.writeValueAsString(draft.snapshot()),AiHistory.time(now),AiHistory.time(now.plusSeconds(600)));
        return id;
    }

    public AiDtos.Proposal get(UUID owner, UUID id) {
        var proposal = find(owner,id,false);
        if ("PENDING".equals(proposal.status()) && !proposal.expiresAt().isAfter(clock.instant()))
            return new AiDtos.Proposal(proposal.id(),proposal.conversationId(),proposal.type(),"EXPIRED",proposal.bookingId(),
                    proposal.serviceId(),proposal.startsAt(),proposal.snapshot(),null,proposal.createdAt(),proposal.expiresAt());
        return proposal;
    }

    @Transactional
    public void dismiss(UUID owner, UUID id) {
        var proposal = find(owner,id,true);
        if ("EXECUTED".equals(proposal.status())) throw AiErrors.conflict("This action has already executed.");
        jdbc.update("UPDATE ai_action_proposals SET status='DISMISSED' WHERE id=?",id);
    }

    @Transactional
    public AiDtos.ActionResult confirm(UUID owner, UUID id, AiDtos.Confirmation input) {
        var proposal = find(owner,id,true);
        if (!"EXECUTED".equals(proposal.status())
                && (!"PENDING".equals(proposal.status()) || !proposal.expiresAt().isAfter(clock.instant())))
            throw AiErrors.conflict("This proposal is no longer available.");
        // Match the booking engine's provider-first locking order before validating the snapshot.
        if (proposal.result() == null) profiles.lock(proposal.snapshot().terms().providerId());
        requireActive(owner);
        if (proposal.result() != null) return proposal.result();
        if (proposal.bookingId() != null) {
            var current = bookings.customerSnapshot(owner,proposal.bookingId());
            checkChangeable(current.booking());
            if (!current.booking().startsAt().equals(proposal.snapshot().originalStart())
                    || !current.booking().status().name().equals(proposal.snapshot().originalStatus())
                    || lastEvent(current) != proposal.snapshot().originalEvent())
                throw AiErrors.conflict("The appointment changed. Review a new proposal.");
        }
        if (proposal.type() != AiDtos.Action.CANCEL) {
            var terms = AiDtos.Terms.from(catalog.lockEligible(proposal.serviceId()));
            if (!terms.equals(proposal.snapshot().terms())
                    || !availability.timeZone(terms.providerId()).equals(proposal.snapshot().timeZone()))
                throw AiErrors.conflict("Service terms or timezone changed. Review a new proposal.");
        }
        if (!proposal.expiresAt().isAfter(clock.instant())) throw AiErrors.conflict("This proposal expired.");
        var result = switch (proposal.type()) {
            case CREATE -> bookings.create(owner,new BookingDtos.CreateRequest(proposal.serviceId(),proposal.startsAt(),
                    optional(input.address(),500),optional(input.notes(),1000)),"ai:"+id);
            case CANCEL -> bookings.cancelCustomer(owner,proposal.bookingId(),AiHistory.clean(input.reason(),500));
            case RESCHEDULE -> bookings.reschedule(owner,proposal.bookingId(),
                    new BookingDtos.RescheduleRequest(proposal.startsAt(),optional(input.address(),500)));
        };
        var row = result.booking();
        var outcome = new AiDtos.ActionResult(row.id(),row.status().name(),row.startsAt(),row.endsAt(),lastEvent(result));
        jdbc.update("UPDATE ai_action_proposals SET status='EXECUTED',result=CAST(? AS jsonb) WHERE id=?",
                json.writeValueAsString(outcome),id);
        return outcome;
    }

    private void requireActive(UUID owner) {
        if (jdbc.query("SELECT id FROM users WHERE id=? AND role='CUSTOMER' AND status='ACTIVE' FOR SHARE",
                (rs,n) -> rs.getObject(1,UUID.class),owner).isEmpty())
            throw new org.springframework.security.access.AccessDeniedException("Customer access denied");
    }

    private AiDtos.Proposal find(UUID owner, UUID id, boolean lock) {
        if (lock && jdbc.query("""
                SELECT c.id FROM ai_conversations c JOIN ai_action_proposals p ON c.id=p.conversation_id
                WHERE p.id=? AND c.customer_id=? FOR UPDATE OF c
                """,(rs,n) -> rs.getObject(1,UUID.class),id,owner).isEmpty()) throw AiErrors.missing();
        return jdbc.query("""
                SELECT p.id,p.conversation_id,p.type,p.status,p.booking_id,p.service_id,p.starts_at,
                       p.snapshot::text,p.result::text,p.created_at,p.expires_at
                FROM ai_action_proposals p JOIN ai_conversations c ON c.id=p.conversation_id
                WHERE p.id=? AND c.customer_id=?
                """ + (lock ? "FOR UPDATE OF p" : ""),this::map,id,owner)
                .stream().findFirst().orElseThrow(AiErrors::missing);
    }

    private AiDtos.Proposal map(ResultSet rs, int row) throws SQLException {
        String result = rs.getString(9);
        return new AiDtos.Proposal(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),AiDtos.Action.valueOf(rs.getString(3)),
                rs.getString(4),rs.getObject(5,UUID.class),rs.getObject(6,UUID.class),
                rs.getTimestamp(7) == null ? null : rs.getTimestamp(7).toInstant(),
                json.readValue(rs.getString(8),AiDtos.Snapshot.class),
                result == null ? null : json.readValue(result,AiDtos.ActionResult.class),rs.getTimestamp(10).toInstant(),
                rs.getTimestamp(11).toInstant());
    }

    private void checkChangeable(BookingDtos.BookingView row) {
        Instant now = clock.instant();
        if (!row.startsAt().isAfter(now) || !(row.status() == BookingDtos.Status.CONFIRMED
                || (row.status() == BookingDtos.Status.PENDING && row.pendingExpiresAt().isAfter(now))))
            throw AiErrors.conflict("This appointment can no longer be changed.");
    }

    private static long lastEvent(BookingDtos.Detail detail) {
        return detail.events().stream().mapToLong(BookingDtos.EventView::id).max().orElse(0);
    }

    private static String optional(String text, int max) {
        return text == null ? null : AiHistory.clean(text,max);
    }
}
