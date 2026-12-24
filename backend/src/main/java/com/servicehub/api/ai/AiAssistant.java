package com.servicehub.api.ai;

import com.servicehub.api.common.error.ApiException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
@Profile("!local")
class AiAssistant {
    private static final Logger log = LoggerFactory.getLogger(AiAssistant.class);
    private static final ZoneId ZONE = ZoneId.of("Asia/Colombo");
    private static final Pattern SENSITIVE = Pattern.compile(
            "(?i)(?:[\\w.+-]+@[\\w.-]+\\.[a-z]{2,}|\\bAIza[\\w-]{15,}|\\beyJ[\\w-]+\\.[\\w-]+\\.[\\w-]+|\\b(?:\\d[ -]?){12,19}\\b|\\b(?:password|api key|refresh token|address|customer notes)\\s*[:=])");
    private final AiSettings settings;
    private final AiModel model;
    private final AiHistory history;
    private final AiTools tools;
    private final AiActions actions;
    private final Clock clock;
    private final Semaphore permits;
    private final String instructions;

    AiAssistant(AiSettings settings, AiModel model, AiHistory history, AiTools tools, AiActions actions, Clock clock) throws IOException {
        this.settings = settings;
        this.model = model;
        this.history = history;
        this.tools = tools;
        this.actions = actions;
        this.clock = clock;
        permits = new Semaphore(settings.concurrency);
        instructions = new ClassPathResource("ai/serviva-system.txt").getContentAsString(StandardCharsets.UTF_8);
    }

    boolean available() { return model.available(); }

    AiDtos.Message send(UUID owner, UUID conversation, AiDtos.Input input) {
        if (!available()) throw AiErrors.unavailable();
        if (input.requestId() == null) throw AiErrors.bad("Supply a unique request identifier.");
        String text = AiHistory.clean(input.message(),settings.input);
        if ((!settings.key.isEmpty() && text.contains(settings.key)) || SENSITIVE.matcher(text).find())
            throw AiErrors.bad("Remove contact details, credentials, addresses and other private information before sending.");
        if (!permits.tryAcquire())
            throw AiErrors.error(HttpStatus.TOO_MANY_REQUESTS,"AI_BUSY","The assistant is busy. Try a new message later.");
        boolean delegated = false;
        boolean reserved = false;
        long started = System.nanoTime();
        try {
            var turn = history.start(owner,conversation,input.requestId(),text);
            if (turn.previous() != null) {
                if ("ASSISTANT".equals(turn.previous().role())) return turn.previous();
                throw AiErrors.conflict("The previous attempt did not complete. Use a new request identifier to try again.");
            }
            reserved = true;
            var messages = new ArrayList<Message>();
            messages.add(new SystemMessage(instructions + "\nCurrent local date is " + LocalDate.now(clock.withZone(ZONE)) + " in " + ZONE));
            int priorCharacters = 0;
            var recent = new ArrayList<AiDtos.Message>();
            for (var entry : turn.context().reversed()) {
                priorCharacters += entry.content().length();
                if (priorCharacters > 10000) break;
                recent.add(entry);
            }
            if (!recent.isEmpty() && "ASSISTANT".equals(recent.getLast().role())) recent.removeLast();
            for (var entry : recent.reversed()) {
                if ("USER".equals(entry.role())) messages.add(new UserMessage(entry.content()));
                else messages.add(new AssistantMessage(entry.content()));
            }
            messages.add(new UserMessage(text));
            var session = tools.session(owner);
            var future = new CompletableFuture<String>();
            Thread worker = Thread.startVirtualThread(() -> {
                try {
                    future.complete(model.generate(messages,session));
                } catch (Throwable failure) {
                    future.completeExceptionally(failure);
                } finally {
                    permits.release();
                }
            });
            delegated = true;
            String reply;
            try {
                reply = future.get(settings.seconds,TimeUnit.SECONDS);
            } catch (TimeoutException ex) {
                worker.interrupt();
                throw AiErrors.error(HttpStatus.GATEWAY_TIMEOUT,"AI_TIMEOUT","The assistant took too long to respond.");
            } catch (InterruptedException ex) {
                worker.interrupt();
                Thread.currentThread().interrupt();
                throw AiErrors.unavailable();
            } catch (ExecutionException ex) {
                if (ex.getCause() instanceof ApiException safe) throw safe;
                throw AiErrors.unavailable();
            }
            reply = safeReply(reply);
            boolean clarify = reply.startsWith("CLARIFY:");
            if (clarify) reply = safeReply(reply.substring("CLARIFY:".length()));
            var draft = session.draft();
            if (draft != null) reply = text.codePoints().anyMatch(ch -> ch >= 0x0D80 && ch <= 0x0DFF)
                    ? "යෝජනාව සූදානම්. තහවුරු කිරීමට පෙර එහි විස්තර පරීක්ෂා කරන්න. කිසිදු වෙන්කිරීමක් වෙනස් කර නැත."
                    : "A proposal is ready. Review its exact details before confirming. No appointment action has executed.";
            var result = history.finish(owner,conversation,input.requestId(),
                    new AiDtos.Reply(draft != null ? "ACTION_PROPOSAL" : clarify ? "CLARIFICATION"
                            : session.facts().isEmpty() ? "TEXT" : "PLATFORM_RESULTS",reply,session.facts()),draft,actions);
            log.info("Assistant completed model={} durationMs={}",settings.model,elapsed(started));
            return result;
        } catch (RuntimeException ex) {
            if (reserved) {
                try { history.fail(conversation,input.requestId()); }
                catch (RuntimeException persistence) { log.warn("Assistant lease cleanup failed; lease expiry will recover it"); }
            }
            log.info("Assistant failure category={} durationMs={}",ex instanceof ApiException safe ? safe.code() : "INTERNAL",elapsed(started));
            throw ex;
        } finally {
            if (!delegated) permits.release();
        }
    }

    private String safeReply(String text) {
        if (text == null || text.isBlank() || text.length() > 5600 || text.indexOf(0) >= 0
                || (!settings.key.isEmpty() && text.contains(settings.key)) || SENSITIVE.matcher(text).find())
            throw AiErrors.error(HttpStatus.BAD_GATEWAY,"AI_INVALID_RESPONSE","The assistant could not return a usable reply.");
        return text.strip().replace('<','‹').replace('>','›');
    }

    private static long elapsed(long start) { return TimeUnit.NANOSECONDS.toMillis(System.nanoTime()-start); }
}
