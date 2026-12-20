package bo.saludplena.media;

/** Formatos de las variantes públicas. WebP es el formato de reserva de AVIF. */
enum ImageFormat {
    AVIF("image/avif"),
    WEBP("image/webp"),
    PNG("image/png");

    private final String mimeType;

    ImageFormat(String mimeType) {
        this.mimeType = mimeType;
    }

    String mimeType() {
        return mimeType;
    }

    String extension() {
        return name().toLowerCase(java.util.Locale.ROOT);
    }
}
