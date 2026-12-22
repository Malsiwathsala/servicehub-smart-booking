package com.servicehub.api.common.error;

import static org.assertj.core.api.Assertions.assertThat;

import com.servicehub.api.common.web.CorrelationIdFilter;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;

class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @AfterEach
    void tearDown() {
        MDC.clear();
    }

    @Test
    void mapsApiExceptionToProblemDetailWithCodeAndRequestId() {
        MDC.put(CorrelationIdFilter.MDC_KEY, "req-test-1");
        ApiException ex = new ApiException(
                HttpStatus.CONFLICT,
                "SLOT_UNAVAILABLE",
                "Booking slot unavailable",
                "The selected time overlaps an existing booking.");

        ProblemDetail pd = handler.handleApiException(ex);

        assertThat(pd.getStatus()).isEqualTo(409);
        assertThat(pd.getTitle()).isEqualTo("Booking slot unavailable");
        assertThat(pd.getDetail()).isEqualTo("The selected time overlaps an existing booking.");
        assertThat(pd.getType().toString()).isEqualTo("https://servicehub.dev/errors/slot-unavailable");
        assertThat(pd.getProperties()).containsEntry("code", "SLOT_UNAVAILABLE");
        assertThat(pd.getProperties()).containsEntry("requestId", "req-test-1");
    }

    @Test
    void hidesInternalExceptionDetails() {
        ProblemDetail pd = handler.handleUnexpected(new RuntimeException("sensitive sql error"));

        assertThat(pd.getStatus()).isEqualTo(500);
        assertThat(pd.getDetail()).doesNotContain("sensitive");
        assertThat(pd.getProperties()).containsEntry("code", "INTERNAL_ERROR");
    }
}
