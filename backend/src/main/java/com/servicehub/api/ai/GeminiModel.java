package com.servicehub.api.ai;

import com.google.genai.Client;
import com.google.genai.types.HttpOptions;
import com.google.genai.types.HttpRetryOptions;
import io.micrometer.observation.ObservationRegistry;
import jakarta.annotation.PreDestroy;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.google.genai.GoogleGenAiChatModel;
import org.springframework.ai.google.genai.GoogleGenAiChatOptions;
import org.springframework.ai.model.tool.ToolCallingManager;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.context.annotation.Profile;
import org.springframework.core.retry.RetryPolicy;
import org.springframework.core.retry.RetryTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
@Profile("!local")
class GeminiModel implements AiModel {
    private static final Logger log = LoggerFactory.getLogger(GeminiModel.class);
    private final AiSettings settings;
    private final ToolCallingManager manager = ToolCallingManager.builder().build();
    private GoogleGenAiChatModel model;

    GeminiModel(AiSettings settings) { this.settings = settings; }
    @Override public boolean available() { return settings.configured(); }

    synchronized GoogleGenAiChatModel model() {
        if (model == null) {
            Client client = Client.builder().apiKey(settings.key).vertexAI(false)
                    .httpOptions(HttpOptions.builder().apiVersion("v1beta").timeout(settings.seconds * 1000)
                            .retryOptions(HttpRetryOptions.builder().attempts(1)).build()).build();
            model = GoogleGenAiChatModel.builder().genAiClient(client).toolCallingManager(manager)
                    .options(GoogleGenAiChatOptions.builder().model(settings.model).build())
                    .retryTemplate(new RetryTemplate(RetryPolicy.withMaxRetries(0)))
                    .observationRegistry(ObservationRegistry.NOOP).build();
        }
        return model;
    }

    @PreDestroy
    synchronized void close() {
        if (model != null) {
            try {
                model.destroy();
            } catch (Exception ex) {
                log.warn("Assistant client shutdown failed");
            } finally {
                model = null;
            }
        }
    }

    @Override
    public String generate(List<Message> context, AiTools.Session tools) {
        var callbacks = tools.callbacks();
        Set<String> allowed = callbacks.stream().map(ToolCallback::getToolDefinition)
                .map(definition -> definition.name()).collect(Collectors.toUnmodifiableSet());
        var options = GoogleGenAiChatOptions.builder().model(settings.model).temperature(0.2)
                .maxOutputTokens(settings.output).candidateCount(1).includeThoughts(false).googleSearchRetrieval(false)
                .includeServerSideToolInvocations(false).toolCallbacks(callbacks).build();
        int calls = 0;
        try {
            for (int round = 0; round <= settings.rounds; round++) {
                if (Thread.currentThread().isInterrupted()) throw AiErrors.unavailable();
                var prompt = new Prompt(context,options);
                var response = model().call(prompt);
                var usage = response.getMetadata().getUsage();
                if (usage != null) log.info("Assistant tokens model={} input={} output={}",settings.model,
                        usage.getPromptTokens(),usage.getCompletionTokens());
                var generation = response.getResult();
                if (generation == null) throw AiErrors.unavailable();
                if (!response.hasToolCalls()) return generation.getOutput().getText();
                var requests = generation.getOutput().getToolCalls();
                calls += requests.size();
                if (round == settings.rounds || calls > settings.calls
                        || requests.stream().anyMatch(call -> !allowed.contains(call.name()) || call.arguments().length() > 3000))
                    throw AiErrors.error(HttpStatus.BAD_GATEWAY,"AI_TOOL_LIMIT","The assistant could not complete the requested tool operation.");
                log.info("Assistant tool cycle model={} calls={}",settings.model,requests.size());
                context = manager.executeToolCalls(prompt,response).conversationHistory();
            }
            throw AiErrors.unavailable();
        } catch (RuntimeException ex) {
            if (ex instanceof com.servicehub.api.common.error.ApiException safe) throw safe;
            for (Throwable cause = ex; cause != null; cause = cause.getCause()) {
                if (cause instanceof com.google.genai.errors.ApiException upstream && upstream.code() == 429)
                    throw AiErrors.error(HttpStatus.SERVICE_UNAVAILABLE,"AI_QUOTA","The assistant provider is currently rate limited.");
                if (cause instanceof java.net.SocketTimeoutException)
                    throw AiErrors.error(HttpStatus.GATEWAY_TIMEOUT,"AI_TIMEOUT","The assistant took too long to respond.");
            }
            throw AiErrors.unavailable();
        }
    }
}
