package bo.saludplena.media;

import java.util.List;

/** Imagen lista para un {@code <picture>}: variantes públicas con sus dimensiones. */
public record MediaImage(int width, int height, List<Source> sources) {

    public record Source(String type, int width, int height, String url) {
    }
}
