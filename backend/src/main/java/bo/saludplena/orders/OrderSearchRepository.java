package bo.saludplena.orders;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Lista de pedidos del panel. */
@Repository
class OrderSearchRepository {

    /** @param total {@code null} hasta que el vendedor envía la cotización */
    record Row(UUID id, String reference, OrderStatus status, Instant createdAt, Instant expiresAt, String city,
            String contactName, boolean withAccount, int products, String subtotal, String total) {
    }

    private static final String FILTER = """
             FROM orders o
            WHERE o.status IN (:statuses)
              AND (:q = '' OR position(lower(unaccent(:q)) IN lower(unaccent(
                    concat_ws(' ', o.reference, o.contact_name, o.contact_phone, o.city)))) > 0)
            """;

    private final JdbcClient jdbc;

    OrderSearchRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    record Counts(long pending, long awaitingAcceptance, long confirmed, long verifiedPayments) {
    }

    Counts counts() {
        // El pago es un evento histórico. Un envío o una devolución no lo vuelve a contar.
        return jdbc.sql("""
                SELECT count(*) FILTER (WHERE status = 'PENDING_CONFIRMATION') AS pending,
                       count(*) FILTER (WHERE status = 'PENDING_ACCEPTANCE') AS awaiting_acceptance,
                       count(*) FILTER (WHERE status = 'CONFIRMED') AS confirmed,
                       (SELECT count(*) FROM payments WHERE kind = 'PAYMENT') AS verified_payments
                FROM orders
                """).query(Counts.class).single();
    }

    List<Row> find(String query, Collection<OrderStatus> statuses, int page, int size) {
        return jdbc.sql("SELECT o.*, (SELECT count(*) FROM order_items i WHERE i.order_id = o.id) AS products"
                + FILTER + " ORDER BY o.created_at DESC, o.id LIMIT :size OFFSET :offset")
                .param("q", query).param("statuses", names(statuses))
                .param("size", size).param("offset", (long) page * size)
                .query((rs, row) -> {
                    OffsetDateTime expiresAt = rs.getObject("expires_at", OffsetDateTime.class);
                    return new Row(rs.getObject("id", UUID.class), rs.getString("reference"),
                            OrderStatus.valueOf(rs.getString("status")),
                            rs.getObject("created_at", OffsetDateTime.class).toInstant(),
                            expiresAt == null ? null : expiresAt.toInstant(), rs.getString("city"),
                            rs.getString("contact_name"), rs.getObject("customer_id") != null, rs.getInt("products"),
                            OrderViews.text(rs.getBigDecimal("subtotal")), OrderViews.text(rs.getBigDecimal("total")));
                })
                .list();
    }

    long count(String query, Collection<OrderStatus> statuses) {
        return jdbc.sql("SELECT count(*)" + FILTER).param("q", query).param("statuses", names(statuses))
                .query(Long.class).single();
    }

    private static List<String> names(Collection<OrderStatus> statuses) {
        return statuses.stream().map(Enum::name).toList();
    }
}
