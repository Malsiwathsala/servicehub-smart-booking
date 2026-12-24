package com.servicehub.api.ai;

import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

@Component
class AiSettings {
    final boolean enabled;
    final String key;
    final String model;
    final int context, input, output, seconds, minute, day, concurrency, calls, rounds;

    AiSettings(Environment env) {
        enabled = "true".equalsIgnoreCase(env.getProperty("AI_ENABLED"));
        key = env.getProperty("GEMINI_API_KEY", "").strip();
        model = env.getProperty("GEMINI_MODEL", "gemini-3.1-flash-lite").strip();
        context = number(env,"AI_MAX_CONTEXT_MESSAGES",8,20);
        input = number(env,"AI_MAX_INPUT_LENGTH",1500,3000);
        output = number(env,"AI_MAX_OUTPUT_TOKENS",700,2000);
        seconds = number(env,"AI_REQUEST_TIMEOUT_SECONDS",20,60);
        minute = number(env,"AI_REQUESTS_PER_MINUTE",3,10);
        day = number(env,"AI_REQUESTS_PER_DAY",12,200);
        concurrency = number(env,"AI_MAX_CONCURRENT_REQUESTS",2,8);
        calls = number(env,"AI_MAX_TOOL_CALLS",6,12);
        rounds = number(env,"AI_MAX_TOOL_ROUNDS",3,5);
    }

    private static int number(Environment env, String name, int fallback, int maximum) {
        try {
            return Math.clamp(Integer.parseInt(env.getProperty(name, Integer.toString(fallback))),1,maximum);
        } catch (NumberFormatException ex) {
            return fallback;
        }
    }

    boolean configured() { return enabled && !key.isBlank() && model.matches("gemini-[a-z0-9.-]{1,70}"); }
}
