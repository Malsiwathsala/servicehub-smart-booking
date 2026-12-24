package com.servicehub.api.ai;

import com.servicehub.api.common.pagination.PageResponse;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.DataClassRowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

@Service
@Profile("!local")
class AiHistory {
    private static final String OWN = " FROM ai_conversations WHERE id=? AND customer_id=?";
    private static final String CONVERSATION = "SELECT id,title,created_at,activity_at";
    private static final String MESSAGE = "SELECT sequence,request_id,role,status,content,metadata::text,created_at FROM ai_messages";
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final AiSettings settings;
    private final JsonMapper json;

    AiHistory(JdbcTemplate jdbc, Clock clock, AiSettings settings, JsonMapper json) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.settings = settings;
        this.json = json;
    }

    record Lease(long nextSequence, UUID pendingRequest, Instant leaseUntil) {}
    record Turn(AiDtos.Message previous, List<AiDtos.Message> context) {}

    @Transactional
    public AiDtos.Conversation create(UUID owner, String title) {
        UUID id = UUID.randomUUID();
        Timestamp now = time(clock.instant());
        // Serialize the per-account conversation cap, independently of model calls.
        jdbc.queryForObject("SELECT id FROM users WHERE id=? FOR UPDATE", UUID.class, owner);
        if (jdbc.queryForObject("SELECT count(*) FROM ai_conversations WHERE customer_id=?", Long.class, owner) >= 50)
            throw AiErrors.conflict("Delete a conversation before creating another.");
        jdbc.update("INSERT INTO ai_conversations(id,customer_id,title,created_at,activity_at) VALUES (?,?,?,?,?)",
                id, owner, title == null ? "New conversation" : clean(title,100), now, now);
        return get(owner,id);
    }

    public AiDtos.Conversation get(UUID owner, UUID id) {
        return jdbc.query(CONVERSATION + OWN, new DataClassRowMapper<>(AiDtos.Conversation.class), id,owner)
                .stream().findFirst().orElseThrow(AiErrors::missing);
    }

    @Transactional
    public AiDtos.Conversation rename(UUID owner, UUID id, String title) {
        if (jdbc.update("UPDATE ai_conversations SET title=? WHERE id=? AND customer_id=?",clean(title,100),id,owner) == 0)
            throw AiErrors.missing();
        return get(owner,id);
    }

    @Transactional
    public void delete(UUID owner, UUID id) {
        if (jdbc.update("DELETE FROM ai_conversations WHERE id=? AND customer_id=?",id,owner) == 0) throw AiErrors.missing();
    }

    @Transactional(readOnly = true)
    public PageResponse<AiDtos.Conversation> list(UUID owner, int page, int size) {
        long offset = offset(page,size);
        long count = jdbc.queryForObject("SELECT count(*) FROM ai_conversations WHERE customer_id=?",Long.class,owner);
        return page(jdbc.query(CONVERSATION + " FROM ai_conversations WHERE customer_id=? ORDER BY activity_at DESC,id DESC LIMIT ? OFFSET ?",
                new DataClassRowMapper<>(AiDtos.Conversation.class), owner,size,offset),page,size,count);
    }

    @Transactional(readOnly = true, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public PageResponse<AiDtos.Message> messages(UUID owner, UUID id, int page, int size) {
        get(owner,id);
        long offset = offset(page,size);
        long count = jdbc.queryForObject("SELECT count(*) FROM ai_messages WHERE conversation_id=?",Long.class,id);
        return page(jdbc.query(MESSAGE + " WHERE conversation_id=? ORDER BY sequence DESC LIMIT ? OFFSET ?",
                this::message,id,size,offset),page,size,count);
    }

    @Transactional
    public Turn start(UUID owner, UUID id, UUID request, String content) {
        Lease lease = lock(owner,id);
        Instant now = clock.instant();
        if (lease.pendingRequest() != null) {
            if (lease.leaseUntil().isAfter(now)) throw AiErrors.conflict("A reply is already in progress.");
            jdbc.update("UPDATE ai_messages SET status='FAILED' WHERE conversation_id=? AND request_id=? AND role='USER'",
                    id,lease.pendingRequest());
            jdbc.update("UPDATE ai_conversations SET pending_request=NULL,lease_until=NULL WHERE id=?",id);
        }
        var previous = jdbc.query(MESSAGE + " WHERE conversation_id=? AND request_id=? ORDER BY sequence DESC",
                this::message,id,request);
        if (!previous.isEmpty()) {
            if (!previous.getLast().content().equals(content)) throw AiErrors.conflict("This request identifier has already been used.");
            return new Turn(previous.getFirst(),List.of());
        }
        if (lease.nextSequence() > 399) throw AiErrors.conflict("This conversation is full. Start another conversation.");
        jdbc.update("DELETE FROM ai_usage WHERE window_start<?", time(now.minus(2,ChronoUnit.DAYS)));
        charge("customer:"+owner, now.truncatedTo(ChronoUnit.MINUTES), settings.minute);
        charge("day",now.truncatedTo(ChronoUnit.DAYS),settings.day);
        var context = jdbc.query(MESSAGE + " WHERE conversation_id=? AND status='COMPLETE' ORDER BY sequence DESC LIMIT ?",
                this::message,id,settings.context);
        insert(id,lease.nextSequence(),request,"USER","PENDING",content,null,now);
        jdbc.update("UPDATE ai_conversations SET next_sequence=next_sequence+2,pending_request=?,lease_until=?,activity_at=? WHERE id=?",
                request,time(now.plusSeconds(settings.seconds+15L)),time(now),id);
        return new Turn(null,context.reversed());
    }

    @Transactional
    public AiDtos.Message finish(UUID owner, UUID id, UUID request, AiDtos.Reply reply, AiActions.Draft draft, AiActions actions) {
        Lease lease = lock(owner,id);
        if (!request.equals(lease.pendingRequest()) || !lease.leaseUntil().isAfter(clock.instant()))
            throw AiErrors.conflict("This reply expired. Send a new message.");
        UUID proposal = draft == null ? null : actions.persistDraft(id,draft);
        var metadata = json.writeValueAsString(new AiDtos.ResponseMetadata(reply.type(),reply.facts(),proposal,false));
        insert(id,lease.nextSequence()-1,request,"ASSISTANT","COMPLETE",reply.text(),metadata,clock.instant());
        jdbc.update("UPDATE ai_messages SET status='COMPLETE' WHERE conversation_id=? AND request_id=? AND role='USER'",id,request);
        release(id,request);
        return jdbc.queryForObject(MESSAGE + " WHERE conversation_id=? AND request_id=? AND role='ASSISTANT'",this::message,id,request);
    }

    @Transactional
    public void fail(UUID id, UUID request) {
        if (release(id,request) == 1)
            jdbc.update("UPDATE ai_messages SET status='FAILED' WHERE conversation_id=? AND request_id=? AND role='USER'",id,request);
    }

    Lease lock(UUID owner, UUID id) {
        return jdbc.query("SELECT next_sequence,pending_request,lease_until" + OWN + " FOR UPDATE",
                new DataClassRowMapper<>(Lease.class),id,owner).stream().findFirst().orElseThrow(AiErrors::missing);
    }

    private int release(UUID id, UUID request) {
        return jdbc.update("UPDATE ai_conversations SET pending_request=NULL,lease_until=NULL,activity_at=? WHERE id=? AND pending_request=?",
                time(clock.instant()),id,request);
    }

    private void charge(String scope, Instant window, int limit) {
        int used = jdbc.queryForObject("""
                INSERT INTO ai_usage(scope,window_start,count) VALUES (?,?,1)
                ON CONFLICT (scope,window_start) DO UPDATE SET count=ai_usage.count+1 RETURNING count
                """,Integer.class,scope,time(window));
        if (used > limit) throw AiErrors.error(HttpStatus.TOO_MANY_REQUESTS,"AI_RATE_LIMIT","Assistant usage limit reached.");
    }

    private void insert(UUID id, long seq, UUID request, String role, String state, String text, String metadata, Instant now) {
        jdbc.update("""
                INSERT INTO ai_messages(conversation_id,sequence,request_id,role,status,content,metadata,created_at)
                VALUES (?,?,?,?,?,?,CAST(? AS jsonb),?)
                """,id,seq,request,role,state,text,metadata,time(now));
    }

    private AiDtos.Message message(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        String metadata = rs.getString(6);
        return new AiDtos.Message(rs.getLong(1),rs.getObject(2,UUID.class),rs.getString(3),rs.getString(4),
                rs.getString(5),metadata == null ? null : json.readTree(metadata),rs.getTimestamp(7).toInstant());
    }

    static String clean(String text, int max) {
        if (text == null || text.isBlank() || text.length() > max || text.indexOf(0) >= 0)
            throw AiErrors.bad("Enter text within the allowed length.");
        return text.strip();
    }

    static Timestamp time(Instant value) { return Timestamp.from(value); }
    private static long offset(int page, int size) {
        if (page < 0 || size < 1 || size > 50 || page > 1000) throw AiErrors.bad("Invalid page or page size.");
        return (long) page*size;
    }
    private static <T> PageResponse<T> page(List<T> rows, int page, int size, long count) {
        return new PageResponse<>(rows,page,size,count,(int)((count+size-1)/size));
    }
}
