package bo.saludplena.customers;

import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Tokens de un solo uso. Solo se guarda el hash; el valor real va únicamente en el correo. */
@Repository
class CustomerTokenRepository {

    enum Purpose {
        VERIFY_EMAIL,
        RESET_PASSWORD
    }

    private final JdbcClient jdbc;

    CustomerTokenRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    UUID insert(UUID customerId, Purpose purpose, String tokenHash, Instant expiresAt) {
        UUID id = UUID.randomUUID();
        jdbc.sql("""
                INSERT INTO customer_action_tokens (id, customer_id, purpose, token_hash, expires_at)
                VALUES (:id, :customerId, :purpose, :hash, :expiresAt)
                """)
                .param("id", id)
                .param("customerId", customerId)
                .param("purpose", purpose.name())
                .param("hash", tokenHash)
                .param("expiresAt", expiresAt.atOffset(ZoneOffset.UTC))
                .update();
        return id;
    }

    /** Consumo atómico: con dos peticiones simultáneas, solo una obtiene el cliente. */
    Optional<UUID> consume(Purpose purpose, String tokenHash) {
        return jdbc.sql("""
                UPDATE customer_action_tokens SET consumed_at = now()
                 WHERE token_hash = :hash AND purpose = :purpose
                   AND consumed_at IS NULL AND expires_at > now()
                RETURNING customer_id
                """)
                .param("hash", tokenHash)
                .param("purpose", purpose.name())
                .query(UUID.class)
                .optional();
    }

    void invalidateAll(UUID customerId, Purpose purpose) {
        jdbc.sql("""
                UPDATE customer_action_tokens SET consumed_at = now()
                 WHERE customer_id = :customerId AND purpose = :purpose AND consumed_at IS NULL
                """)
                .param("customerId", customerId)
                .param("purpose", purpose.name())
                .update();
    }

    int deleteExpiredBefore(Instant limit) {
        return jdbc.sql("DELETE FROM customer_action_tokens WHERE expires_at < :limit")
                .param("limit", limit.atOffset(ZoneOffset.UTC))
                .update();
    }
}
