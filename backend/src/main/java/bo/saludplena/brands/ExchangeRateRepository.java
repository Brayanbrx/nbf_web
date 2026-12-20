package bo.saludplena.brands;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Historial del tipo de cambio: solo se agregan filas. */
@Repository
class ExchangeRateRepository {

    record RateChange(String oldRate, String newRate, String reason, int productsAffected, String changedBy,
            Instant createdAt) {
    }

    private final JdbcClient jdbc;

    ExchangeRateRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    void insert(UUID brandId, BigDecimal oldRate, BigDecimal newRate, String reason, int productsAffected,
            UUID changedBy, String changedByLabel) {
        jdbc.sql("""
                INSERT INTO brand_exchange_rate_history
                    (brand_id, old_rate, new_rate, reason, products_affected, changed_by, changed_by_label)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """)
                .params(brandId, oldRate, newRate, reason, productsAffected, changedBy, changedByLabel)
                .update();
    }

    List<RateChange> findRecent(UUID brandId, int limit) {
        return jdbc.sql("""
                SELECT old_rate, new_rate, reason, products_affected, changed_by_label, created_at
                FROM brand_exchange_rate_history WHERE brand_id = ? ORDER BY id DESC LIMIT ?
                """)
                .params(brandId, limit)
                .query((rs, row) -> new RateChange(rs.getBigDecimal("old_rate").toPlainString(),
                        rs.getBigDecimal("new_rate").toPlainString(), rs.getString("reason"),
                        rs.getInt("products_affected"), rs.getString("changed_by_label"),
                        rs.getObject("created_at", OffsetDateTime.class).toInstant()))
                .list();
    }
}
