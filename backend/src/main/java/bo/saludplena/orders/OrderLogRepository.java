package bo.saludplena.orders;

import bo.saludplena.brands.BrandOrders.PendingOrder;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Historial de estados, claves de idempotencia y vencimientos. */
@Repository
class OrderLogRepository {

    /** @param response {@code null} si ya pasó el plazo para repetir la respuesta */
    record Attempt(String requestHash, UUID orderId, byte[] response) {
    }

    /** @param actor nombre de usuario si fue alguien del panel */
    record Event(OrderStatus status, String actorType, String actor, String reason, Instant createdAt) {
    }

    private final JdbcClient jdbc;

    OrderLogRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Reserva la clave para este pedido. Si otra petición la está usando, espera a que termine; devuelve
     * {@code false} si aquella registró su pedido, y {@code true} si falló y la clave quedó libre.
     */
    boolean claim(String keyHash, String requestHash, UUID orderId, byte[] response, Instant expiresAt) {
        return jdbc.sql("""
                INSERT INTO order_idempotency (key_hash, request_hash, order_id, response_ciphertext, expires_at)
                VALUES (:key, :request, :order, :response, :expiresAt)
                ON CONFLICT (key_hash) DO NOTHING
                """)
                .param("key", keyHash).param("request", requestHash).param("order", orderId)
                .param("response", response).param("expiresAt", expiresAt.atOffset(ZoneOffset.UTC))
                .update() == 1;
    }

    Optional<Attempt> findAttempt(String keyHash) {
        return jdbc.sql("""
                SELECT request_hash, order_id, CASE WHEN expires_at > now() THEN response_ciphertext END AS response
                FROM order_idempotency WHERE key_hash = ?
                """)
                .param(keyHash)
                .query((rs, row) -> new Attempt(rs.getString("request_hash"), rs.getObject("order_id", UUID.class),
                        rs.getBytes("response")))
                .optional();
    }

    /** Olvida las respuestas guardadas cuyo plazo terminó. La clave sigue reservada. */
    void forgetResponses() {
        jdbc.sql("""
                UPDATE order_idempotency SET response_ciphertext = NULL
                WHERE response_ciphertext IS NOT NULL AND expires_at <= now()
                """).update();
    }

    /** @param from {@code null} al registrarse */
    void record(UUID orderId, OrderStatus from, OrderStatus to, String actorType, UUID actorId, String reason) {
        jdbc.sql("""
                INSERT INTO order_status_history (order_id, from_status, to_status, actor_type, actor_id, reason)
                VALUES (?, ?, ?, ?, ?, ?)
                """)
                .params(orderId, from == null ? null : from.name(), to.name(), actorType, actorId, reason)
                .update();
    }

    /** Del más antiguo al más nuevo. */
    List<Event> findHistory(UUID orderId) {
        return jdbc.sql("""
                SELECT h.*, u.username FROM order_status_history h
                LEFT JOIN users u ON h.actor_type = 'ADMIN' AND u.id = h.actor_id
                WHERE h.order_id = ? ORDER BY h.id
                """)
                .param(orderId)
                .query((rs, row) -> new Event(OrderStatus.valueOf(rs.getString("to_status")),
                        rs.getString("actor_type"), rs.getString("username"), rs.getString("reason"),
                        rs.getTimestamp("created_at").toInstant()))
                .list();
    }

    /**
     * Vence lo que nadie confirmó o aceptó a tiempo. Repetirlo no cambia nada. Lo ya aceptado no vence solo: el
     * pago puede estar hecho y falta verificarlo.
     */
    int expireOverdue() {
        return jdbc.sql("""
                WITH expired AS (
                    UPDATE orders SET status = 'EXPIRED', version = version + 1, updated_at = now()
                    WHERE status IN ('PENDING_CONFIRMATION', 'PENDING_ACCEPTANCE') AND expires_at <= now()
                    RETURNING id, old.status AS previous
                )
                INSERT INTO order_status_history (order_id, from_status, to_status, actor_type, reason)
                SELECT id, previous, 'EXPIRED', 'SYSTEM', 'Venció el plazo' FROM expired
                """).update();
    }

    List<PendingOrder> findPending(UUID brandId) {
        return jdbc.sql("""
                SELECT o.reference, o.status, o.created_at FROM orders o
                WHERE o.status IN ('PENDING_CONFIRMATION', 'PENDING_ACCEPTANCE')
                  AND (EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id AND i.brand_id = :brand)
                    OR EXISTS (SELECT 1 FROM order_item_components c WHERE c.order_id = o.id AND c.brand_id = :brand))
                ORDER BY o.created_at, o.id
                """)
                .param("brand", brandId)
                .query((rs, row) -> new PendingOrder(rs.getString("reference"), rs.getString("status"),
                        rs.getTimestamp("created_at").toInstant()))
                .list();
    }
}
