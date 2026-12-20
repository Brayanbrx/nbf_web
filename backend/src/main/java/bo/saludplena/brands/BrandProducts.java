package bo.saludplena.brands;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/** Precios de los productos de una marca. Lo implementa el catálogo, que es su dueño. */
public interface BrandProducts {

    record PriceChange(UUID productId, String name, String sku, String basePrice, String currentPrice,
            String newPrice) {
    }

    /** Qué precio en bolivianos tendría cada producto con ese tipo de cambio. Rechaza los que no son válidos. */
    List<PriceChange> pricesAt(UUID brandId, BigDecimal exchangeRate);

    /** Recalcula los precios en la transacción actual y devuelve cuántos cambiaron. */
    int applyExchangeRate(UUID brandId, BigDecimal exchangeRate);
}
