package com.servicehub.api.ai;

import com.servicehub.api.common.error.ApiException;
import org.springframework.http.HttpStatus;

final class AiErrors {
    private AiErrors() {}

    static ApiException bad(String detail) { return error(HttpStatus.BAD_REQUEST, "AI_INVALID_INPUT", detail); }
    static ApiException missing() { return error(HttpStatus.NOT_FOUND, "AI_NOT_FOUND", "The requested record is unavailable."); }
    static ApiException conflict(String detail) { return error(HttpStatus.CONFLICT, "AI_CONFLICT", detail); }
    static ApiException unavailable() { return error(HttpStatus.SERVICE_UNAVAILABLE, "AI_UNAVAILABLE", "Assistant generation is unavailable."); }
    static ApiException error(HttpStatus status, String code, String detail) {
        return new ApiException(status, code, "Assistant request unavailable", detail);
    }
}
