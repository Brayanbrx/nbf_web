package bo.saludplena.orders;

import bo.saludplena.catalog.Availability;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Cotizaciones del vendedor. Una revisión no se edita: se reemplaza por otra. */
@Repository
class QuoteRepository {

    /** @param createdBy nombre de usuario del vendedor */
    record SellerQuote(UUID id, int revision, BigDecimal subtotal, BigDecimal shipping, BigDecimal total,
            String message, UUID qrAssetId, Instant expiresAt, String createdBy, Instant createdAt,
            Instant acceptedAt, Instant replacedAt, List<OrderItem> items) {
    }

    private final JdbcClient jdbc;

    QuoteRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Todas las revisiones, de la más nueva a la más antigua. */
    List<SellerQuote> findAll(UUID orderId) {
        Map<UUID, List<OrderItem>> items = new HashMap<>();
        jdbc.sql("""
                SELECT i.* FROM order_quote_items i JOIN order_quotes q ON q.id = i.quote_id
                WHERE q.order_id = ? ORDER BY i.quote_id, i.position
                """)
                .param(orderId)
                .query(rs -> {
                    items.computeIfAbsent(rs.getObject("quote_id", UUID.class), id -> new ArrayList<>()).add(item(rs));
                });
        return jdbc.sql("""
                SELECT q.*, u.username FROM order_quotes q JOIN users u ON u.id = q.created_by
                WHERE q.order_id = ? ORDER BY q.revision DESC
                """)
                .param(orderId)
                .query((rs, row) -> new SellerQuote(rs.getObject("id", UUID.class), rs.getInt("revision"),
                        rs.getBigDecimal("subtotal"), rs.getBigDecimal("shipping_amount"), rs.getBigDecimal("total"),
                        rs.getString("message"), rs.getObject("qr_asset_id", UUID.class), instant(rs, "expires_at"),
                        rs.getString("username"), instant(rs, "created_at"), instant(rs, "accepted_at"),
                        instant(rs, "replaced_at"), items.get(rs.getObject("id", UUID.class))))
                .list();
    }

    /** La vigente: como máximo hay una. */
    Optional<SellerQuote> findCurrent(UUID orderId) {
        return findAll(orderId).stream().filter(quote -> quote.replacedAt() == null).findFirst();
    }

    /** Reemplaza la vigente y guarda la nueva. Devuelve su número de revisión. */
    int insert(UUID orderId, List<OrderItem> items, BigDecimal subtotal, BigDecimal shipping, String message,
            UUID qrAssetId, Instant expiresAt, UUID createdBy) {
        jdbc.sql("UPDATE order_quotes SET replaced_at = now() WHERE order_id = ? AND replaced_at IS NULL")
                .param(orderId).update();
        UUID id = UUID.randomUUID();
        int revision = jdbc.sql("""
                INSERT INTO order_quotes (id, order_id, revision, subtotal, shipping_amount, total, message,
                    qr_asset_id, expires_at, created_by)
                VALUES (:id, :order, (SELECT coalesce(max(revision), 0) + 1 FROM order_quotes WHERE order_id = :order),
                    :subtotal, :shipping, :total, :message, :qr, :expiresAt, :createdBy)
                RETURNING revision
                """)
                .param("id", id).param("order", orderId).param("subtotal", subtotal).param("shipping", shipping)
                .param("total", subtotal.add(shipping)).param("message", message).param("qr", qrAssetId)
                .param("expiresAt", expiresAt.atOffset(ZoneOffset.UTC)).param("createdBy", createdBy)
                .query(Integer.class).single();
        for (int i = 0; i < items.size(); i++) {
            OrderItem item = items.get(i);
            jdbc.sql("""
                    INSERT INTO order_quote_items (quote_id, position, product_id, brand_id, sku, product_name,
                        brand_name, net_content, availability, quantity, unit_price, line_total,
                        bundle_id)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """)
                    .params(id, i, item.productId(), item.brandId(), item.sku(), item.productName(), item.brandName(),
                            item.netContent(), item.availability().name(), item.quantity(), item.unitPrice(),
                            item.lineTotal(), item.bundleId())
                    .update();
        }
        return revision;
    }

    void markAccepted(UUID quoteId) {
        jdbc.sql("UPDATE order_quotes SET accepted_at = now() WHERE id = ?").param(quoteId).update();
    }

    /** Pedidos por pagar cuya cotización vigente lleva otro QR. */
    List<String> unpaidWithOtherQr(UUID qrAssetId) {
        return jdbc.sql("""
                SELECT o.reference FROM orders o
                JOIN order_quotes q ON q.order_id = o.id AND q.replaced_at IS NULL
                WHERE o.status IN ('PENDING_ACCEPTANCE', 'CONFIRMED') AND q.qr_asset_id <> ?
                ORDER BY o.created_at, o.id
                """)
                .param(qrAssetId).query(String.class).list();
    }

    private static OrderItem item(ResultSet rs) throws SQLException {
        return new OrderItem(rs.getObject("product_id", UUID.class), rs.getObject("brand_id", UUID.class),
                rs.getString("sku"), rs.getString("product_name"), rs.getString("brand_name"),
                rs.getString("net_content"), Availability.valueOf(rs.getString("availability")),
                rs.getInt("quantity"), rs.getBigDecimal("unit_price"), rs.getBigDecimal("line_total"),
                rs.getObject("bundle_id", UUID.class));
    }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        OffsetDateTime value = rs.getObject(column, OffsetDateTime.class);
        return value == null ? null : value.toInstant();
    }
}
