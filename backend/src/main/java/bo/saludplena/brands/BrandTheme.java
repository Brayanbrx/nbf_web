package bo.saludplena.brands;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.util.UUID;

/** Aspecto de la marca: valores de listas cerradas, nunca CSS libre. */
@Embeddable
record BrandTheme(
        @Column(table = "brand_themes", name = "primary_color") String primaryColor,
        @Column(table = "brand_themes", name = "secondary_color") String secondaryColor,
        @Column(table = "brand_themes", name = "accent_color") String accentColor,
        @Column(table = "brand_themes", name = "background_color") String backgroundColor,
        @Column(table = "brand_themes", name = "text_color") String textColor,
        @Enumerated(EnumType.STRING) @Column(table = "brand_themes", name = "font") Font font,
        @Enumerated(EnumType.STRING) @Column(table = "brand_themes", name = "radius") Radius radius,
        @Column(table = "brand_themes", name = "favicon_asset_id") UUID faviconId) {

    /** Archivo, Literata y Nunito. Ninguna es la de Salud Plena (Figtree), para que se note el cambio. */
    enum Font {
        SANS,
        SERIF,
        ROUNDED
    }

    enum Radius {
        NONE,
        SMALL,
        MEDIUM,
        LARGE
    }

    /** Punto de partida neutral, distinto del azul de Salud Plena. */
    static BrandTheme initial() {
        return new BrandTheme("#374151", "#6b7280", "#b45309", "#ffffff", "#1a2433", Font.SANS, Radius.MEDIUM, null);
    }
}
