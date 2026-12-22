package com.servicehub.api.auth;

import static org.assertj.core.api.Assertions.*;

import java.util.Base64;
import org.junit.jupiter.api.Test;

class TokenSecretsTest {
    @Test
    void producesRandomOpaqueTokensAndStableHashes() {
        String first = TokenSecrets.generate();
        assertThat(first).matches("[A-Za-z0-9_-]{43}");
        assertThat(TokenSecrets.generate()).isNotEqualTo(first);
        assertThat(TokenSecrets.hash(first)).matches("[a-f0-9]{64}")
                .isEqualTo(TokenSecrets.hash(first)).isNotEqualTo(first);
    }

    @Test
    void refusesInvalidSigningKey() {
        JwtConfiguration config = new JwtConfiguration();
        assertThatThrownBy(() -> config.jwtKey("not a base64 key")).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> config.jwtKey(Base64.getEncoder().encodeToString(new byte[16])))
                .isInstanceOf(IllegalStateException.class);
    }
}
