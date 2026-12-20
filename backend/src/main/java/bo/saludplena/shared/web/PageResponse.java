package bo.saludplena.shared.web;

import java.util.List;

/** Página de resultados: {@code page} en base cero, {@code size} 24 por defecto y 100 como máximo. */
public record PageResponse<T>(List<T> items, int page, int size, long total) {

    public static final String DEFAULT_SIZE = "24";
    private static final int MAX_SIZE = 100;
    /** Evita que {@code page × size} se desborde. */
    private static final int MAX_PAGE = 1_000_000;

    public static int clampSize(int size) {
        return Math.clamp(size, 1, MAX_SIZE);
    }

    public static int clampPage(int page) {
        return Math.clamp(page, 0, MAX_PAGE);
    }
}
