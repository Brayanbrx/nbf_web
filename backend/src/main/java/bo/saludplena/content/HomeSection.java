package bo.saludplena.content;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Embeddable
record HomeSection(
        @Enumerated(EnumType.STRING) @Column(name = "section_type") Type type,
        String title, String body,
        @Column(name = "button_label") String buttonLabel,
        @Column(name = "image_alt") String imageAlt,
        @Column(name = "desktop_asset_id") UUID desktopImageId,
        @Column(name = "mobile_asset_id") UUID mobileImageId,
        @JdbcTypeCode(SqlTypes.JSON) List<HomeItem> items,
        boolean enabled,
        @Column(name = "video_url") String videoUrl,
        @Column(name = "product_slug") String productSlug) {

    enum Type {
        HERO, GOALS, BRANDS, FEATURED, NEWEST, BUNDLES, BUY_STEPS, BANNER, STORY,
        FAQ, STEPS, STATS, HIGHLIGHTS, CONTACT, VIDEO, SPOTLIGHT;

        boolean single() {
            return switch (this) {
                case HERO, GOALS, BRANDS, FEATURED, NEWEST, BUNDLES, BUY_STEPS -> true;
                default -> false;
            };
        }
    }

    record HomeItem(String question, String answer) {
    }
}
