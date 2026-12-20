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
        @Enumerated(EnumType.STRING) @Column(name = "section_type") Type baseType,
        @Enumerated(EnumType.STRING) @Column(name = "variant") Type variant,
        String title,
        String body,
        @Column(name = "button_label") String buttonLabel,
        @Column(name = "image_alt") String imageAlt,
        @Column(name = "desktop_asset_id") UUID desktopImageId,
        @Column(name = "mobile_asset_id") UUID mobileImageId,
        @JdbcTypeCode(SqlTypes.JSON) List<Faq> items,
        boolean enabled,
        /** Canónico: lo arma {@link bo.saludplena.shared.YoutubeLink}. */
        @Column(name = "video_url") String videoUrl,
        /** Producto de la sección. Sin él se usa el primer destacado. */
        @Column(name = "product_slug") String productSlug) {

    // El formato básico permite que una versión anterior lea también las secciones nuevas.
    BrandSection(Type type, String title, String body, String buttonLabel, String imageAlt,
            UUID desktopImageId, UUID mobileImageId, List<Faq> items, boolean enabled, String videoUrl,
            String productSlug) {
        this(type.base(), type == type.base() ? null : type, title, body, buttonLabel, imageAlt,
                desktopImageId, mobileImageId, items, enabled, videoUrl, productSlug);
    }

    Type type() {
        return variant == null ? baseType : variant;
    }

    enum Type {
        HERO,
        STORY,
        /** Productos destacados: los elige el panel y los guarda el catálogo. */
        FEATURED,
        FAQ, BANNER, HIGHLIGHTS, STEPS, STATS, CONTACT, BUNDLES, SPOTLIGHT, NEWEST, VIDEO;

        Type base() {
            return switch (this) {
                case HIGHLIGHTS, STEPS, STATS -> FAQ;
                case BANNER, CONTACT, BUNDLES, SPOTLIGHT, NEWEST, VIDEO -> STORY;
                default -> this;
            };
        }

        boolean single() {
            return switch (this) {
                case HERO, FEATURED, BUNDLES, NEWEST -> true;
                default -> false;
            };
        }
    }

    record Faq(String question, String answer) {
    }
}
