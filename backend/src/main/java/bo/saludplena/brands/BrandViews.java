package bo.saludplena.brands;

import bo.saludplena.brands.BrandSection.Faq;
import bo.saludplena.media.MediaAsset;
import bo.saludplena.media.MediaImage;
import bo.saludplena.media.MediaService;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.stereotype.Component;

/** Convierte marcas en las respuestas del panel y de la tienda, cargando sus imágenes de una vez. */
@Component
class BrandViews {

    record Summary(UUID id, String name, String slug, BrandStatus status, MediaAsset logo,
            PriceCurrency priceCurrency, String exchangeRate) {
    }

    record Theme(String primaryColor, String secondaryColor, String accentColor, String backgroundColor,
            String textColor, BrandTheme.Font font, BrandTheme.Radius radius, MediaAsset favicon,
            List<ThemeCheck> checks) {
    }

    record Section(BrandSection.Type type, String title, String body, String buttonLabel, String imageAlt,
            MediaAsset desktopImage, MediaAsset mobileImage, List<Faq> items, boolean enabled, String videoUrl,
            String productSlug) {
    }

    record Detail(UUID id, String name, String slug, String tagline, String description, BrandStatus status,
            boolean wasPublished, MediaAsset logo, PriceCurrency priceCurrency, String exchangeRate,
            Instant exchangeRateUpdatedAt, Theme theme, List<Section> sections, int version) {
    }

    record PublicTheme(String primaryColor, String secondaryColor, String accentColor, String backgroundColor,
            String textColor, BrandTheme.Font font, BrandTheme.Radius radius, MediaImage favicon) {
    }

    /** Incluye el tema: la tienda viste con él el catálogo y las fichas de la marca sin otra consulta. */
    record PublicSummary(String name, String slug, String tagline, MediaImage logo, PublicTheme theme) {
    }

    record PublicSection(BrandSection.Type type, String title, String body, String buttonLabel, String imageAlt,
            MediaImage desktopImage, MediaImage mobileImage, List<Faq> items, String videoUrl, String productSlug) {
    }

    /** {@code slug} es siempre el vigente: si difiere del pedido, la tienda redirige con 301. */
    record PublicDetail(String name, String slug, String tagline, String description, MediaImage logo,
            PublicTheme theme, List<PublicSection> sections, List<BrandSection.Type> hiddenTypes) {
    }

    private final MediaService media;

    BrandViews(MediaService media) {
        this.media = media;
    }

    List<Summary> summaries(Collection<Brand> brands) {
        Map<UUID, MediaAsset> images = media.find(brands.stream().map(Brand::logoId).toList());
        return brands.stream().map(b -> new Summary(b.id(), b.name(), b.slug(), b.status(),
                get(images, b.logoId()), b.priceCurrency(), b.exchangeRate().toPlainString())).toList();
    }

    Detail detail(Brand b) {
        Map<UUID, MediaAsset> images = images(b);
        BrandTheme t = b.theme();
        Theme theme = new Theme(t.primaryColor(), t.secondaryColor(), t.accentColor(), t.backgroundColor(),
                t.textColor(), t.font(), t.radius(), get(images, t.faviconId()), ThemeCheck.of(t));
        List<Section> sections = b.sections().stream()
                .map(s -> new Section(s.type(), s.title(), s.body(), s.buttonLabel(), s.imageAlt(),
                        get(images, s.desktopImageId()), get(images, s.mobileImageId()), s.items(), s.enabled(),
                        s.videoUrl(), s.productSlug()))
                .toList();
        return new Detail(b.id(), b.name(), b.slug(), b.tagline(), b.description(), b.status(), b.wasPublished(),
                get(images, b.logoId()), b.priceCurrency(), b.exchangeRate().toPlainString(),
                b.exchangeRateUpdatedAt(), theme, sections, b.version());
    }

    List<PublicSummary> publicSummaries(Collection<Brand> brands) {
        Map<UUID, MediaAsset> images = media.find(
                brands.stream().flatMap(b -> Stream.of(b.logoId(), b.theme().faviconId())).toList());
        return brands.stream().map(b -> new PublicSummary(b.name(), b.slug(), b.tagline(),
                image(images, b.logoId()), publicTheme(b.theme(), images))).toList();
    }

    PublicDetail publicDetail(Brand b) {
        Map<UUID, MediaAsset> images = images(b);
        List<PublicSection> sections = b.sections().stream().filter(BrandSection::enabled)
                .map(s -> new PublicSection(s.type(), s.title(), s.body(), s.buttonLabel(), s.imageAlt(),
                        image(images, s.desktopImageId()), image(images, s.mobileImageId()), s.items(),
                        s.videoUrl(), s.productSlug()))
                .toList();
        return new PublicDetail(b.name(), b.slug(), b.tagline(), b.description(), image(images, b.logoId()),
                publicTheme(b.theme(), images), sections,
                b.sections().stream().filter(s -> !s.enabled()).map(BrandSection::type).distinct().toList());
    }

    private static PublicTheme publicTheme(BrandTheme t, Map<UUID, MediaAsset> images) {
        return new PublicTheme(t.primaryColor(), t.secondaryColor(), t.accentColor(), t.backgroundColor(),
                t.textColor(), t.font(), t.radius(), image(images, t.faviconId()));
    }

    private Map<UUID, MediaAsset> images(Brand b) {
        List<UUID> ids = new ArrayList<>();
        ids.add(b.logoId());
        ids.add(b.theme().faviconId());
        b.sections().forEach(s -> {
            ids.add(s.desktopImageId());
            ids.add(s.mobileImageId());
        });
        return media.find(ids);
    }

    private static MediaAsset get(Map<UUID, MediaAsset> images, UUID id) {
        return id == null ? null : images.get(id);
    }

    private static MediaImage image(Map<UUID, MediaAsset> images, UUID id) {
        MediaAsset asset = get(images, id);
        return asset == null ? null : asset.image();
    }
}
