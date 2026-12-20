package bo.saludplena.brands;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Aviso sobre los colores de un tema (REQ-BRD-04). Avisa antes de publicar, pero no lo impide. */
record ThemeCheck(String code, String message) {

    private static final String SALUD_PLENA_PRIMARY = "#0053a6";
    private static final BigDecimal MIN_TEXT_CONTRAST = new BigDecimal("4.5");
    private static final int MIN_DISTANCE = 10;

    static List<ThemeCheck> of(BrandTheme theme) {
        List<ThemeCheck> checks = new ArrayList<>();
        double text = ColorMath.contrast(theme.textColor(), theme.backgroundColor());
        if (text < MIN_TEXT_CONTRAST.doubleValue()) {
            checks.add(new ThemeCheck("TEXT_CONTRAST",
                    "El texto no se lee bien sobre el fondo: contraste %s a 1 y hace falta 4,5 a 1."
                            .formatted(oneDecimal(text))));
        }
        double primary = ColorMath.contrast(theme.primaryColor(), theme.backgroundColor());
        if (primary < MIN_TEXT_CONTRAST.doubleValue()) {
            checks.add(new ThemeCheck("PRIMARY_CONTRAST",
                    "El color principal cuesta de leer en enlaces y títulos: contraste %s a 1, se recomienda 4,5 a 1."
                            .formatted(oneDecimal(primary))));
        }
        if (ColorMath.deltaE2000(theme.primaryColor(), SALUD_PLENA_PRIMARY) < MIN_DISTANCE) {
            checks.add(new ThemeCheck("PRIMARY_TOO_SIMILAR",
                    "El color principal se parece mucho al azul de Salud Plena: al entrar no se notará el cambio."));
        }
        return checks;
    }

    /** Hacia abajo: 4,46 no debe leerse como 4,5. */
    private static String oneDecimal(double value) {
        return String.format(Locale.forLanguageTag("es-BO"), "%.1f", Math.floor(value * 10) / 10);
    }
}
