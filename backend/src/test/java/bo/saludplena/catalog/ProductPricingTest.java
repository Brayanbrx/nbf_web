package bo.saludplena.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class ProductPricingTest {

    @ParameterizedTest
    @CsvSource({
            "12.35, 9.8000, 121.03",
            "10.00, 1.0000, 10.00",
            // Justo en la mitad: sube (HALF_UP), también donde HALF_EVEN bajaría.
            "0.50, 0.0500, 0.03",
            "1.00, 0.1250, 0.13",
            "1.00, 0.1249, 0.12",
            "9999999.99, 1.0000, 9999999.99"})
    void pricesAreRoundedHalfUpToCents(String base, String rate, String expected) {
        assertThat(ProductPricing.inBolivianos(new BigDecimal(base), new BigDecimal(rate)).toPlainString())
                .isEqualTo(expected);
    }
}
