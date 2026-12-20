package bo.saludplena.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import bo.saludplena.shared.web.ApiException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import org.junit.jupiter.api.Test;

class SecurityPrimitivesTest {

    private static final String KEY = "clave-fija-solo-para-pruebas-automaticas";

    @Test
    void longPasswordsAreNotTruncatedAtBcryptLimit() {
        PasswordHasher hasher = new PasswordHasher();
        String prefix = "ñ".repeat(60); // 120 bytes: BCrypt solo vería los primeros 72
        String hash = hasher.hash(prefix + "final-uno");
        assertThat(hash).startsWith("{bcrypt-sha384}$2").doesNotContain("final-uno");
        assertThat(hasher.matches(prefix + "final-uno", hash)).isTrue();
        assertThat(hasher.matches(prefix + "final-dos", hash)).isFalse();
    }

    @Test
    void payloadCipherDetectsTamperingAndWrongContext() throws Exception {
        PayloadCipher cipher = new PayloadCipher(KEY);
        byte[] encrypted = cipher.encrypt("contenido ñandú", "id-1");
        assertThat(cipher.decrypt(encrypted, "id-1")).isEqualTo("contenido ñandú");
        assertThat(new String(encrypted, StandardCharsets.ISO_8859_1)).doesNotContain("contenido");
        assertThat(cipher.encrypt("contenido ñandú", "id-1")).isNotEqualTo(encrypted);
        assertThatThrownBy(() -> cipher.decrypt(encrypted, "id-2")).isInstanceOf(IllegalStateException.class);
        encrypted[encrypted.length - 1] ^= 1;
        assertThatThrownBy(() -> cipher.decrypt(encrypted, "id-1")).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void missingOrShortEncryptionKeyPreventsStartup() {
        assertThatThrownBy(() -> new PayloadCipher("")).hasMessageContaining("app_encryption_key");
        assertThatThrownBy(() -> new PayloadCipher("corta")).hasMessageContaining("app_encryption_key");
    }

    @Test
    void rateLimiterBlocksPerSubjectAndRecoversAfterTheWindow() throws Exception {
        RateLimiter limiter = new RateLimiter(new RateLimitProperties(
                Map.of("regla", new RateLimitProperties.Rule(2, Duration.ofMillis(200)))));
        limiter.hit("regla", "a");
        limiter.hit("regla", "a");
        assertThatThrownBy(() -> limiter.hit("regla", "a")).isInstanceOf(ApiException.class);
        limiter.hit("regla", "b");
        Thread.sleep(250);
        limiter.hit("regla", "a");
    }

    @Test
    void tokensAndTemporaryPasswordsAreRandom() {
        assertThat(SecureTokens.newToken()).hasSize(43).isNotEqualTo(SecureTokens.newToken());
        assertThat(SecureTokens.newTemporaryPassword())
                .matches("([A-HJ-NP-Za-km-z2-9]{4}-){3}[A-HJ-NP-Za-km-z2-9]{4}")
                .isNotEqualTo(SecureTokens.newTemporaryPassword());
    }
}
