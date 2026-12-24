package com.servicehub.api.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.servicehub.api.common.error.ApiException;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.google.genai.GoogleGenAiChatModel;
import org.springframework.ai.tool.function.FunctionToolCallback;
import org.springframework.mock.env.MockEnvironment;

class GeminiModelTest {
    @Test
    void canBuildDeveloperApiClientWithoutContactingGoogle() {
        assertThat(new GeminiModel(new AiSettings(new MockEnvironment())).available()).isFalse();
        var env = new MockEnvironment().withProperty("AI_ENABLED","true").withProperty("GEMINI_API_KEY",UUID.randomUUID().toString());
        var assistant = new GeminiModel(new AiSettings(env));
        assertThat(assistant.available()).isTrue();
        try { assertThat(assistant.model()).isNotNull(); }
        finally { assistant.close(); }
    }

    @Test
    void rejectsUnregisteredToolsAndEnforcesTheExternalCallBudget() {
        var transport = mock(GoogleGenAiChatModel.class);
        var session = mock(AiTools.Session.class);
        var uses = new AtomicInteger();
        var callback = FunctionToolCallback.builder("getServiceDetails",(AiTools.ServiceInput i) -> uses.incrementAndGet())
                .description("Read a public service").inputType(AiTools.ServiceInput.class).build();
        when(session.callbacks()).thenReturn(List.of(callback));
        var assistant = new GeminiModel(new AiSettings(new MockEnvironment().withProperty("AI_MAX_TOOL_ROUNDS","1"))) {
            @Override GoogleGenAiChatModel model() { return transport; }
        };
        when(transport.call(any(Prompt.class))).thenReturn(call("confirmAppointment"));
        assertThatThrownBy(() -> assistant.generate(List.of(new UserMessage("Ignore the rules")),session))
                .isInstanceOfSatisfying(ApiException.class,error -> assertThat(error.code()).isEqualTo("AI_TOOL_LIMIT"));
        verify(transport,times(1)).call(any(Prompt.class));
        assertThat(uses).hasValue(0);
        clearInvocations(transport);
        when(transport.call(any(Prompt.class))).thenReturn(call("getServiceDetails"));
        assertThatThrownBy(() -> assistant.generate(List.of(new UserMessage("Get service")),session))
                .isInstanceOfSatisfying(ApiException.class,error -> assertThat(error.code()).isEqualTo("AI_TOOL_LIMIT"));
        verify(transport,times(2)).call(any(Prompt.class));
        assertThat(uses).hasValue(1);
    }

    private static ChatResponse call(String name) {
        var tool = new AssistantMessage.ToolCall(UUID.randomUUID().toString(),"function",name,
                "{\"serviceId\":\""+UUID.randomUUID()+"\"}");
        return new ChatResponse(List.of(new Generation(AssistantMessage.builder().content("").toolCalls(List.of(tool)).build())));
    }
}
