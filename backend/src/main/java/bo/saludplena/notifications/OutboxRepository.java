package bo.saludplena.notifications;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class OutboxRepository {

    record PendingEmail(UUID id, String template, byte[] payload, int attempt) {
    }

    private final JdbcClient jdbc;

    OutboxRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    void insert(UUID id, String eventKey, UUID customerId, String template, byte[] payload, Instant expiresAt) {
        jdbc.sql("""
                INSERT INTO notification_outbox (id, event_key, customer_id, template, payload_ciphertext, expires_at)
                VALUES (:id, :eventKey, :customerId, :template, :payload, :expiresAt)
                ON CONFLICT (event_key) DO NOTHING
                """)
                .param("id", id)
                .param("eventKey", eventKey)
                .param("customerId", customerId)
                .param("template", template)
                .param("payload", payload)
                .param("expiresAt", expiresAt.atOffset(ZoneOffset.UTC))
                .update();
    }

    /**
     * Toma un correo pendiente y lo reserva durante {@code lease}: si el proceso muere a mitad del envío,
     * vuelve a estar disponible. SKIP LOCKED permite varios trabajadores sin duplicar envíos.
     */
    Optional<PendingEmail> claimNext(Duration lease) {
        return jdbc.sql("""
                UPDATE notification_outbox
                   SET attempt_count = attempt_count + 1,
                       next_attempt_at = now() + make_interval(secs => :leaseSeconds)
                 WHERE id = (SELECT id FROM notification_outbox
                              WHERE status = 'PENDING' AND next_attempt_at <= now() AND expires_at > now()
                              ORDER BY next_attempt_at
                              LIMIT 1
                              FOR UPDATE SKIP LOCKED)
                RETURNING id, template, payload_ciphertext, attempt_count
                """)
                .param("leaseSeconds", lease.toSeconds())
                .query((rs, row) -> new PendingEmail(
                        rs.getObject("id", UUID.class),
                        rs.getString("template"),
                        rs.getBytes("payload_ciphertext"),
                        rs.getInt("attempt_count")))
                .optional();
    }

    /** Cierra el correo y borra su contenido. */
    void complete(UUID id, String status) {
        jdbc.sql("""
                UPDATE notification_outbox
                   SET status = :status, payload_ciphertext = NULL, completed_at = now()
                 WHERE id = :id
                """)
                .param("status", status)
                .param("id", id)
                .update();
    }

    void retryAfter(UUID id, Duration delay) {
        jdbc.sql("""
                UPDATE notification_outbox
                   SET next_attempt_at = now() + make_interval(secs => :delaySeconds)
                 WHERE id = :id AND status = 'PENDING'
                """)
                .param("delaySeconds", delay.toSeconds())
                .param("id", id)
                .update();
    }

    int expireOverdue() {
        return jdbc.sql("""
                UPDATE notification_outbox
                   SET status = 'EXPIRED', payload_ciphertext = NULL, completed_at = now()
                 WHERE status = 'PENDING' AND expires_at <= now()
                """)
                .update();
    }
}
