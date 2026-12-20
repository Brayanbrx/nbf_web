package bo.saludplena.brands;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Bloque de la landing. Textos planos: la tienda los pinta escapados, sin HTML. */
@Embeddable
record BrandSection(
        @Enumerated(EnumType.STRING) @Column(name = "section_type") Type type,
        String title,
        String body,
        @Column(name = "button_label") String buttonLabel,
        @Column(name = "image_alt") String imageAlt,
        @Column(name = "desktop_asset_id") UUID desktopImageId,
        @Column(name = "mobile_asset_id") UUID mobileImageId,
        @JdbcTypeCode(SqlTypes.JSON) List<Faq> items,
        boolean enabled) {

    enum Type {
        HERO,
        STORY,
        /** Productos destacados: los elige el panel y los guarda el catálogo. */
        FEATURED,
        FAQ
    }

    record Faq(String question, String answer) {
    }
}
