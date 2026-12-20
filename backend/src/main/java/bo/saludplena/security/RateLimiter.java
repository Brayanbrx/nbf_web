package bo.saludplena.security;

import bo.saludplena.shared.web.ApiException;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Límite de intentos por ventana fija, en memoria. Suficiente para V1 (un solo backend); con varias
 * réplicas habría que llevarlo a un almacén compartido. Las claves se guardan como hash.
 */
@Component
@EnableConfigurationProperties(RateLimitProperties.class)
public class RateLimiter {

    private record Window(Instant endsAt, int count) {
    }

    private final Map<String, RateLimitProperties.Rule> rules;
    private final Map<String, Window> windows = new ConcurrentHashMap<>();

    RateLimiter(RateLimitProperties properties) {
        this.rules = properties.rules();
    }

    /** Cuenta un intento y lanza 429 si supera el límite de la regla. */
    public void hit(String rule, String subject) {
        RateLimitProperties.Rule limit = rule(rule);
        Instant now = Instant.now();
        Window window = windows.compute(key(rule, subject), (k, current) ->
                current == null || !current.endsAt().isAfter(now)
                        ? new Window(now.plus(limit.window()), 1)
                        : new Window(current.endsAt(), current.count() + 1));
        if (window.count() > limit.max()) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_REQUESTS",
                    "Demasiados intentos. Espera unos minutos y vuelve a probar.");
        }
    }

    /** Olvida los intentos, p. ej. tras iniciar sesión correctamente. */
    public void reset(String rule, String subject) {
        windows.remove(key(rule, subject));
    }

    @Scheduled(fixedDelay = 60_000)
    void purge() {
        Instant now = Instant.now();
        windows.values().removeIf(window -> !window.endsAt().isAfter(now));
    }

    private RateLimitProperties.Rule rule(String name) {
        RateLimitProperties.Rule rule = rules.get(name);
        if (rule == null) {
            throw new IllegalStateException("Límite no configurado: " + name);
        }
        return rule;
    }

    private static String key(String rule, String subject) {
        return rule + ":" + SecureTokens.sha256(subject);
    }
}
