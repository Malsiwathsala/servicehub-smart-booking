package com.servicehub.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.servicehub.api.support.PostgresIntegrationTestBase;
import jakarta.servlet.http.Cookie;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@TestPropertySource(properties = "app.auth.secure-cookies=true")
class SecureCookieIntegrationTest extends PostgresIntegrationTestBase {

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;

    @Test
    void usesSecureHostPrefixedCookiesAndAcceptsCsrfHeader() throws Exception {
        String email = UUID.randomUUID() + "@example.test";
        String password = TokenSecrets.generate();
        String address = "secure-cookie-" + UUID.randomUUID();
        try {
            var csrfResponse = mvc.perform(get("/api/auth/csrf").secure(true))
                    .andExpect(status().isOk()).andReturn().getResponse();
            Cookie csrf = csrfResponse.getCookie("__Host-servicehub_csrf");
            assertCookie(csrf);
            String csrfToken = JsonPath.read(csrfResponse.getContentAsString(), "$.token");
            mvc.perform(post("/api/auth/register").secure(true).cookie(csrf)
                    .header("X-XSRF-TOKEN", csrfToken).contentType(MediaType.APPLICATION_JSON)
                    .content("""
                            {"email":"%s","password":"%s","displayName":"Secure Cookie Test","role":"CUSTOMER"}
                            """.formatted(email, password))).andExpect(status().isCreated());
            var loginResponse = mvc.perform(post("/api/auth/login").secure(true).cookie(csrf)
                    .header("X-XSRF-TOKEN", csrfToken).contentType(MediaType.APPLICATION_JSON)
                    .with(request -> { request.setRemoteAddr(address); return request; })
                    .content("""
                            {"email":"%s","password":"%s"}
                            """.formatted(email, password))).andExpect(status().isOk()).andReturn().getResponse();
            Cookie refresh = loginResponse.getCookie("__Host-servicehub_refresh");
            assertCookie(refresh);
            mvc.perform(post("/api/auth/refresh").secure(true).cookie(csrf, refresh)
                    .header("X-XSRF-TOKEN", csrfToken)).andExpect(status().isOk());
        } finally {
            jdbc.update("DELETE FROM users WHERE email=?", email);
            jdbc.update("DELETE FROM login_attempts WHERE bucket_key IN (?,?)",
                    "email:" + TokenSecrets.hash(email), "ip:" + TokenSecrets.hash(address));
        }
    }

    private static void assertCookie(Cookie cookie) {
        assertThat(cookie).isNotNull();
        assertThat(cookie.isHttpOnly()).isTrue();
        assertThat(cookie.getSecure()).isTrue();
        assertThat(cookie.getPath()).isEqualTo("/");
        assertThat(cookie.getDomain()).isNull();
        assertThat(cookie.getAttribute("SameSite")).isEqualTo("Lax");
    }
}
