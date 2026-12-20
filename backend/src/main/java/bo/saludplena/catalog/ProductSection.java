package bo.saludplena.catalog;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Bloque de la página de un producto. Textos planos: la tienda los pinta escapados, sin HTML. */
@Embeddable
record ProductSection(
        @Enumerated(EnumType.STRING) @Column(name = "section_type") Type type,
        String title,
        String body,
        @Column(name = "button_label") String buttonLabel,
        @Column(name = "asset_id") UUID imageId,
        @Column(name = "image_alt") String imageAlt,
        @Column(name = "image_right") boolean imageRight,
        @JdbcTypeCode(SqlTypes.JSON) List<Item> items,
        /** Canónico: lo arma {@link bo.saludplena.shared.YoutubeLink}. */
        @Column(name = "video_url") String videoUrl,
        /** {@code null}: el propio de cada tipo. */
        @Enumerated(EnumType.STRING) Background background,
        boolean enabled) {

    enum Type {
        STORY, HIGHLIGHTS, STEPS, STATS, VIDEO, CONTACT,
        /** Una sola, siempre al final de la ficha. */
        FAQ;

        boolean isList() {
            return this == HIGHLIGHTS || this == STEPS || this == STATS || this == FAQ;
        }
    }

    enum Background {
        PLAIN, SOFT, BRAND
    }

    record Item(String question, String answer) {
    }
}
