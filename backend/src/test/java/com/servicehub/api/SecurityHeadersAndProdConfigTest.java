package com.servicehub.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.servicehub.api.support.PostgresIntegrationTestBase;
import java.io.IOException;
import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.core.io.ClassPathResource;
import org.springframework.test.web.servlet.MockMvc;

@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class SecurityHeadersAndProdConfigTest extends PostgresIntegrationTestBase {

    @Autowired
    private MockMvc mvc;

    @Test
    void appliesHardenedSecurityHeadersOnHttpsResponses() throws Exception {
        mvc.perform(get("/api/health").secure(true))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Referrer-Policy", "strict-origin-when-cross-origin"))
                .andExpect(header().string("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()"))
                .andExpect(header().string("Strict-Transport-Security", "max-age=31536000 ; includeSubDomains"));
    }

    @Test
    void productionProfileDisablesDocsAiStackTracesAndRequiresEnvSecrets() throws IOException {
        Properties props = new Properties();
        try (var stream = new ClassPathResource("application-prod.properties").getInputStream()) {
            props.load(stream);
        }
        assertThat(props.getProperty("springdoc.api-docs.enabled")).isEqualTo("false");
        assertThat(props.getProperty("springdoc.swagger-ui.enabled")).isEqualTo("false");
        assertThat(props.getProperty("spring.ai.model.chat")).isEqualTo("none");
        assertThat(props.getProperty("app.auth.secure-cookies")).isEqualTo("true");
        assertThat(props.getProperty("server.error.include-stacktrace")).isEqualTo("never");
        assertThat(props.getProperty("server.error.include-message")).isEqualTo("never");
        assertThat(props.getProperty("server.error.include-binding-errors")).isEqualTo("never");
        assertThat(props.getProperty("server.error.include-exception")).isEqualTo("false");
        assertThat(props.getProperty("management.endpoint.health.show-details")).isEqualTo("never");
        assertThat(props.getProperty("spring.servlet.multipart.enabled")).isEqualTo("false");
        assertThat(props.getProperty("spring.datasource.url")).isEqualTo("${DB_URL}");
        assertThat(props.getProperty("spring.datasource.username")).isEqualTo("${DB_USERNAME}");
        assertThat(props.getProperty("spring.datasource.password")).isEqualTo("${DB_PASSWORD}");
        assertThat(props.getProperty("app.cors.allowed-origins")).isEqualTo("${CORS_ALLOWED_ORIGINS}");
        assertThat(props.getProperty("server.shutdown")).isEqualTo("graceful");
        assertThat(props.getProperty("spring.datasource.hikari.maximum-pool-size")).isEqualTo("10");
        assertThat(props.getProperty("server.compression.enabled")).isEqualTo("true");
    }
}
