package bo.saludplena.catalog;

import bo.saludplena.brands.BrandDirectory;
import bo.saludplena.brands.BrandProducts;
import bo.saludplena.shared.web.ApiException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Único lugar donde se calcula un precio en bolivianos (ADR-0007). */
@Component
class ProductPricing implements BrandProducts {

    static final BigDecimal MAX_PRICE = new BigDecimal("9999999.99");
    private static final int DECIMALS = 2;

    private final JdbcClient jdbc;
    private final BrandDirectory brands;

    ProductPricing(JdbcClient jdbc, BrandDirectory brands) {
        this.jdbc = jdbc;
        this.brands = brands;
    }

    static BigDecimal inBolivianos(BigDecimal basePrice, BigDecimal exchangeRate) {
        return basePrice.multiply(exchangeRate).setScale(DECIMALS, RoundingMode.HALF_UP);
    }

    private static boolean isValid(BigDecimal price) {
        return price.signum() > 0 && price.compareTo(MAX_PRICE) <= 0;
    }

    /** Precio en bolivianos con el tipo de cambio vigente, que queda bloqueado hasta terminar. */
    @Transactional(propagation = Propagation.MANDATORY)
    public BigDecimal priceFor(UUID brandId, BigDecimal basePrice) {
        BigDecimal price = inBolivianos(basePrice, brands.lockExchangeRate(brandId));
        if (!isValid(price)) {
            throw ApiException.invalidField("basePrice",
                    "En bolivianos serían %s: debe quedar entre 0,01 y 9999999,99."
                            .formatted(price.toPlainString().replace('.', ',')));
        }
        return price;
    }

    @Override
    @Transactional(readOnly = true)
    public List<PriceChange> pricesAt(UUID brandId, BigDecimal exchangeRate) {
        return jdbc.sql("""
                SELECT id, name, sku, base_price, price FROM products
                WHERE brand_id = ? AND base_price IS NOT NULL ORDER BY search_normalize(name), id
                """)
                .param(brandId)
                .query((rs, row) -> {
                    BigDecimal base = rs.getBigDecimal("base_price");
                    BigDecimal next = inBolivianos(base, exchangeRate);
                    if (!isValid(next)) {
                        throw ApiException.invalidField("exchangeRate",
                                "Con ese tipo de cambio, «%s» costaría Bs %s: no es un precio válido.".formatted(
                                        rs.getString("name"), next.toPlainString().replace('.', ',')));
                    }
                    return new PriceChange(rs.getObject("id", UUID.class), rs.getString("name"),
                            rs.getString("sku"), base.toPlainString(), rs.getBigDecimal("price").toPlainString(),
                            next.toPlainString());
                })
                .list();
    }

    @Override
    @Transactional(readOnly = true)
    public boolean has(UUID brandId, String slug) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM products WHERE brand_id = ? AND slug = ?"
                + " AND publication_status <> 'ARCHIVED')")
                .params(brandId, slug).query(Boolean.class).single();
    }

    /** {@code round()} de PostgreSQL sobre NUMERIC redondea igual que HALF_UP con importes positivos. */
    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public int applyExchangeRate(UUID brandId, BigDecimal exchangeRate) {
        return jdbc.sql("""
                UPDATE products SET price = round(base_price * :rate, 2), version = version + 1, updated_at = now()
                WHERE brand_id = :brand AND base_price IS NOT NULL AND price <> round(base_price * :rate, 2)
                """)
                .param("rate", exchangeRate).param("brand", brandId).update();
    }
}
