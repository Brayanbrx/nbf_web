package bo.saludplena.brands;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import bo.saludplena.brands.BrandTheme.Font;
import bo.saludplena.brands.BrandTheme.Radius;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** REQ-BRD-04. */
class ColorMathTest {

    /** Pares de referencia publicados por Sharma, Wu y Dalal (2005), tabla 1. */
    @ParameterizedTest
    @CsvSource({
            "50.0000, 2.6772, -79.7751, 50.0000, 0.0000, -82.7485, 2.0425",
            "50.0000, -1.3802, -84.2814, 50.0000, 0.0000, -82.7485, 1.0000",
            "50.0000, 0.0000, 0.0000, 50.0000, -1.0000, 2.0000, 2.3669",
            "50.0000, 2.4900, -0.0010, 50.0000, -2.4900, 0.0011, 7.2195",
            "50.0000, 2.5000, 0.0000, 73.0000, 25.0000, -18.0000, 27.1492",
            "60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387, 1.2644",
            "22.7233, 20.0904, -46.6940, 23.0331, 14.9730, -42.5619, 2.0373",
            "90.8027, -2.0831, 1.4410, 91.1528, -1.6435, 0.0447, 1.4441"})
    void matchesThePublishedCiede2000Values(double l1, double a1, double b1, double l2, double a2, double b2,
            double expected) {
        double[] first = {l1, a1, b1};
        double[] second = {l2, a2, b2};
        assertThat(ColorMath.deltaE2000(first, second)).isCloseTo(expected, within(0.0001));
        assertThat(ColorMath.deltaE2000(second, first)).isCloseTo(expected, within(0.0001));
    }

    @Test
    void measuresContrastAsWcagDoes() {
        assertThat(ColorMath.contrast("#000000", "#ffffff")).isCloseTo(21, within(0.001));
        assertThat(ColorMath.contrast("#767676", "#ffffff")).isCloseTo(4.54, within(0.01));
        assertThat(ColorMath.contrast("#777777", "#ffffff")).isCloseTo(4.48, within(0.01));
    }

    @Test
    void theInitialThemeHasNoWarnings() {
        assertThat(ThemeCheck.of(BrandTheme.initial())).isEmpty();
    }

    @Test
    void warnsAboutUnreadableTextAndAPrimaryTooCloseToSaludPlena() {
        assertThat(codes("#0053a6", "#ffffff", "#777777")).containsExactly("TEXT_CONTRAST", "PRIMARY_TOO_SIMILAR");
        assertThat(codes("#0a5aad", "#ffffff", "#1a2433")).containsExactly("PRIMARY_TOO_SIMILAR");
        assertThat(codes("#27a22c", "#ffffff", "#1a2433")).containsExactly("PRIMARY_CONTRAST");
        assertThat(codes("#7a1f5c", "#ffffff", "#1a2433")).isEmpty();
    }

    /** 4,48 se queda corto: el mensaje no puede decir «4,5 y hace falta 4,5». */
    @Test
    void neverRoundsAFailingContrastUp() {
        ThemeCheck check = ThemeCheck.of(theme("#7a1f5c", "#ffffff", "#777777")).getFirst();
        assertThat(check.message()).contains("4,4 a 1");
    }

    private static List<String> codes(String primary, String background, String text) {
        return ThemeCheck.of(theme(primary, background, text)).stream().map(ThemeCheck::code).toList();
    }

    private static BrandTheme theme(String primary, String background, String text) {
        return new BrandTheme(primary, "#6b7280", "#b45309", background, text, Font.SANS, Radius.SMALL, null);
    }
}
