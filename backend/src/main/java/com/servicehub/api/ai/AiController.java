package com.servicehub.api.ai;

import com.servicehub.api.common.pagination.PageResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/customer/ai")
@Profile("!local")
@SecurityRequirement(name="bearerAuth")
@Tag(name="Serviva booking assistant")
class AiController {
    private final AiHistory history;
    private final AiAssistant assistant;
    private final AiActions actions;

    AiController(AiHistory history, AiAssistant assistant, AiActions actions) {
        this.history = history;
        this.assistant = assistant;
        this.actions = actions;
    }

    record Status(boolean available, String privacyNotice) {}

    @GetMapping("/status")
    Status status() { return new Status(assistant.available(),
            "Chat text is sent to Google Gemini. Keep addresses, credentials, payment information and private details out of chat."); }

    @PostMapping("/conversations")
    @ResponseStatus(HttpStatus.CREATED)
    AiDtos.Conversation create(@AuthenticationPrincipal Jwt jwt, @RequestBody(required=false) AiDtos.Title input) {
        return history.create(owner(jwt),input == null ? null : input.title());
    }

    @GetMapping("/conversations")
    PageResponse<AiDtos.Conversation> list(@AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue="0") int page,
                                          @RequestParam(defaultValue="20") int size) {
        return history.list(owner(jwt),page,size);
    }

    @GetMapping("/conversations/{id}")
    AiDtos.Conversation get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) { return history.get(owner(jwt),id); }

    @PatchMapping("/conversations/{id}")
    AiDtos.Conversation rename(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id,@RequestBody AiDtos.Title input) {
        return history.rename(owner(jwt),id,input.title());
    }

    @DeleteMapping("/conversations/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id) { history.delete(owner(jwt),id); }

    @GetMapping("/conversations/{id}/messages")
    PageResponse<AiDtos.Message> messages(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id,
                                        @RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size) {
        return history.messages(owner(jwt),id,page,size);
    }

    @PostMapping("/conversations/{id}/messages")
    AiDtos.Message send(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id,@RequestBody AiDtos.Input input) {
        return assistant.send(owner(jwt),id,input);
    }

    @GetMapping("/actions/{id}")
    AiDtos.Proposal action(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id) { return actions.get(owner(jwt),id); }

    @PostMapping("/actions/{id}/confirm")
    AiDtos.ActionResult confirm(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id,
                                @RequestBody(required=false) AiDtos.Confirmation input) {
        return actions.confirm(owner(jwt),id,input == null ? new AiDtos.Confirmation(null,null,null) : input);
    }

    @PostMapping("/actions/{id}/dismiss")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void dismiss(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id) { actions.dismiss(owner(jwt),id); }

    private static UUID owner(Jwt jwt) { return UUID.fromString(jwt.getSubject()); }
}
