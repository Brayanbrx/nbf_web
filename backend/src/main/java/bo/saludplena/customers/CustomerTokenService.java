package bo.saludplena.customers;

import bo.saludplena.customers.CustomerTokenRepository.Purpose;
import bo.saludplena.security.SecureTokens;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Emite y consume tokens de verificación (24 h) y de restablecimiento (30 min), D-24 y D-25. */
@Component
class CustomerTokenService {

    record IssuedToken(UUID id, String value, Instant expiresAt) {
    }

    private static final Duration VERIFY_TTL = Duration.ofHours(24);
    private static final Duration RESET_TTL = Duration.ofMinutes(30);
    private static final Duration RETENTION = Duration.ofDays(7);

    private final CustomerTokenRepository repository;

    CustomerTokenService(CustomerTokenRepository repository) {
        this.repository = repository;
    }

    /** El token nuevo anula los anteriores del mismo tipo. */
    @Transactional(propagation = Propagation.MANDATORY)
    public IssuedToken issue(UUID customerId, Purpose purpose) {
        repository.invalidateAll(customerId, purpose);
        String value = SecureTokens.newToken();
        Instant expiresAt = Instant.now().plus(purpose == Purpose.VERIFY_EMAIL ? VERIFY_TTL : RESET_TTL);
        UUID id = repository.insert(customerId, purpose, SecureTokens.sha256(value), expiresAt);
        return new IssuedToken(id, value, expiresAt);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<UUID> consume(Purpose purpose, String value) {
        return repository.consume(purpose, SecureTokens.sha256(value));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void invalidateAll(UUID customerId, Purpose purpose) {
        repository.invalidateAll(customerId, purpose);
    }

    @Scheduled(fixedDelay = 6 * 60 * 60 * 1000L, initialDelay = 10 * 60 * 1000L)
    @Transactional
    public void purgeOld() {
        repository.deleteExpiredBefore(Instant.now().minus(RETENTION));
    }
}
