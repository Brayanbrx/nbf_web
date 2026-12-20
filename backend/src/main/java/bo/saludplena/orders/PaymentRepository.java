package bo.saludplena.orders;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Abonos y devoluciones que alguien comprobó en el banco o recibió en efectivo. Solo se agregan filas. */
@Repository
class PaymentRepository {

    enum Kind {
        PAYMENT,
        REFUND
    }

    enum Method {
        /** QR o transferencia: se comprueba en el banco. */
        BANK,
        CASH
    }

    record Movement(Kind kind, Method method, BigDecimal amount, String bankReference, String note, String recordedBy,
            Instant recordedAt) {
    }

    private final JdbcClient jdbc;

    PaymentRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    void insert(UUID orderId, Kind kind, Method method, BigDecimal amount, String bankReference, String note,
            UUID recordedBy) {
        jdbc.sql("""
                INSERT INTO payments (id, order_id, kind, method, amount, bank_reference, note, recorded_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """)
                .params(UUID.randomUUID(), orderId, kind.name(), method.name(), amount, bankReference, note,
                        recordedBy)
                .update();
    }

    List<Movement> findAll(UUID orderId) {
        return jdbc.sql("""
                SELECT p.*, u.username FROM payments p JOIN users u ON u.id = p.recorded_by
                WHERE p.order_id = ? ORDER BY p.recorded_at
                """)
                .param(orderId)
                .query((rs, row) -> new Movement(Kind.valueOf(rs.getString("kind")),
                        Method.valueOf(rs.getString("method")), rs.getBigDecimal("amount"),
                        rs.getString("bank_reference"), rs.getString("note"), rs.getString("username"),
                        rs.getObject("recorded_at", OffsetDateTime.class).toInstant()))
                .list();
    }
}
