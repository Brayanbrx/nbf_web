package bo.saludplena.security;

import java.time.Duration;
import java.util.Map;
import org.springframework.boot.context.properties.ConfigurationProperties;

/** Límites configurables en {@code saludplena.rate-limit.rules.<nombre>}. */
@ConfigurationProperties("saludplena.rate-limit")
record RateLimitProperties(Map<String, Rule> rules) {

    record Rule(int max, Duration window) {
    }
}
