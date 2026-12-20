package bo.saludplena.media;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** REQ-MED-01: qué anchos se generan, sin ampliar nunca. */
class MediaPurposeTest {

    @Test
    void productImagesGetEveryStandardWidth() {
        assertThat(MediaPurpose.PRODUCT.variantWidths(3000, 3000)).containsExactly(320, 640, 960, 1280);
    }

    @Test
    void smallImagesAreNeverEnlarged() {
        assertThat(MediaPurpose.PRODUCT.variantWidths(700, 700)).containsExactly(320, 640, 700);
        assertThat(MediaPurpose.PRODUCT.variantWidths(640, 800)).containsExactly(320, 640);
    }

    @Test
    void tallImagesAreLimitedByHeight() {
        // 1080 × 1350 como máximo: una imagen de 1500 × 3000 se queda en 675 px de ancho.
        assertThat(MediaPurpose.BANNER_MOBILE.variantWidths(1500, 3000)).containsExactly(480, 675);
    }

    @Test
    void qrCodesNeverHavePublicVariants() {
        assertThat(MediaPurpose.QR.variantWidths(1000, 1000)).isEmpty();
        assertThat(MediaPurpose.QR.isPrivate()).isTrue();
    }
}
