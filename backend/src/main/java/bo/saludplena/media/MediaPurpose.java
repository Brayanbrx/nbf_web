package bo.saludplena.media;

import java.util.ArrayList;
import java.util.List;

/** Uso de una imagen: fija el tamaño mínimo aceptado y las variantes que se generan. */
public enum MediaPurpose {
    LOGO(160, 40, 640, 640, List.of(160, 320), List.of(ImageFormat.WEBP, ImageFormat.PNG), true),
    FAVICON(64, 64, 180, 180, List.of(32, 64), List.of(ImageFormat.PNG), true),
    BANNER_DESKTOP(1200, 400, 1920, 960, List.of(960, 1440), List.of(ImageFormat.AVIF, ImageFormat.WEBP), false),
    BANNER_MOBILE(600, 400, 1080, 1350, List.of(480, 750), List.of(ImageFormat.AVIF, ImageFormat.WEBP), false),
    PRODUCT(600, 600, 1280, 1920, List.of(320, 640, 960), List.of(ImageFormat.AVIF, ImageFormat.WEBP), false),
    /** Privado: se guarda sin pérdida y nunca genera variantes públicas. */
    QR(300, 300, 0, 0, List.of(), List.of(), true);

    private final int minWidth;
    private final int minHeight;
    private final int maxWidth;
    private final int maxHeight;
    private final List<Integer> smallerWidths;
    private final List<ImageFormat> formats;
    private final boolean lossless;

    MediaPurpose(int minWidth, int minHeight, int maxWidth, int maxHeight, List<Integer> smallerWidths,
            List<ImageFormat> formats, boolean lossless) {
        this.minWidth = minWidth;
        this.minHeight = minHeight;
        this.maxWidth = maxWidth;
        this.maxHeight = maxHeight;
        this.smallerWidths = smallerWidths;
        this.formats = formats;
        this.lossless = lossless;
    }

    int minWidth() {
        return minWidth;
    }

    int minHeight() {
        return minHeight;
    }

    List<ImageFormat> formats() {
        return formats;
    }

    boolean lossless() {
        return lossless;
    }

    boolean requiresSquare() {
        return this == FAVICON || this == QR;
    }

    boolean isPrivate() {
        return formats.isEmpty();
    }

    /** Anchos de las variantes, de menor a mayor: nunca se amplía ni se deforma la imagen. */
    List<Integer> variantWidths(int width, int height) {
        if (isPrivate()) {
            return List.of();
        }
        int largest = Math.min(Math.min(width, maxWidth), Math.max(1, (int) ((long) width * maxHeight / height)));
        List<Integer> widths = new ArrayList<>(smallerWidths.stream().filter(w -> w < largest).toList());
        widths.add(largest);
        return widths;
    }
}
