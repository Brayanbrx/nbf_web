package bo.saludplena.catalog;

import bo.saludplena.brands.BrandDirectory.BrandInfo;
import bo.saludplena.brands.BrandStatus;
import bo.saludplena.brands.PriceCurrency;
import bo.saludplena.catalog.ProductSearchRepository.Row;
import bo.saludplena.media.MediaAsset;
import bo.saludplena.media.MediaImage;
import bo.saludplena.media.MediaService;
import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.stereotype.Component;

/** Convierte productos en las respuestas del panel y de la tienda, cargando sus fotos de una vez. */
@Component
class ProductViews {

    record BrandOption(UUID id, String name, String slug, BrandStatus status, PriceCurrency priceCurrency,
            String exchangeRate) {

        static BrandOption of(BrandInfo b) {
            return new BrandOption(b.id(), b.name(), b.slug(), b.status(), b.priceCurrency(),
                    b.exchangeRate().toPlainString());
        }
    }

    record Summary(UUID id, String name, String slug, String sku, String brandName, PublicationStatus status,
            Availability availability, PriceCurrency priceCurrency, String basePrice, String price,
            MediaAsset image) {
    }

    record Image(MediaAsset image, String alt) {
    }

    record Section(ProductSection.Type type, String title, String body, String buttonLabel, MediaAsset desktopImage,
            String imageAlt, boolean imageRight, List<ProductSection.Item> items, String videoUrl,
            ProductSection.Background background, boolean enabled) {
    }

    record Detail(UUID id, BrandOption brand, String name, String slug, String sku, UUID categoryId,
            Presentation presentation, Availability availability, String netContent, String description,
            String ingredients, String directions, String warnings, String allergens, Set<UUID> goalIds,
            List<Image> images, PublicationStatus status, boolean wasPublished, String basePrice, String price,
            String summary, List<Section> sections, int version) {
    }

    record Link(String name, String slug) {
    }

    /** {@code price} siempre en bolivianos; el precio base y el tipo de cambio no salen del panel. */
    record PublicCard(String name, String slug, Link brand, String price, String currency,
            Presentation presentation, String netContent, Availability availability, MediaImage image,
            String imageAlt) {
    }

    record PublicPhoto(MediaImage image, String alt) {
    }

    /** Con los mismos nombres que las secciones de una marca: la tienda las pinta igual. */
    record PublicSection(ProductSection.Type type, String title, String body, String buttonLabel,
            MediaImage desktopImage, String imageAlt, boolean imageRight, List<ProductSection.Item> items,
            String videoUrl, ProductSection.Background background) {
    }

    /** {@code slug} es siempre el vigente: si difiere del pedido, la tienda redirige con 301. */
    record PublicDetail(String name, String slug, String sku, Link brand, List<Link> categories,
            List<WellnessGoalService.PublicGoal> goals, String price, String currency, Availability availability,
            Presentation presentation, String netContent, String description, String ingredients,
            String directions, String warnings, String allergens, List<PublicPhoto> images,
            String summary, List<PublicSection> sections, List<PublicCard> related) {
    }

    private static final String CURRENCY = "BOB";

    private final MediaService media;

    ProductViews(MediaService media) {
        this.media = media;
    }

    List<Summary> summaries(List<Row> rows, Collection<BrandInfo> brands) {
        Map<UUID, MediaAsset> images = images(rows);
        Map<UUID, BrandInfo> byId = byId(brands);
        return rows.stream().map(r -> {
            BrandInfo brand = byId.get(r.brandId());
            return new Summary(r.id(), r.name(), r.slug(), r.sku(), brand.name(), r.status(), r.availability(),
                    brand.priceCurrency(), text(r.basePrice()), text(r.price()), get(images, r.imageId()));
        }).toList();
    }

    Detail detail(Product p, BrandInfo brand) {
        Map<UUID, MediaAsset> found = images(p);
        List<Image> images = p.images().stream().map(i -> new Image(found.get(i.imageId()), i.alt())).toList();
        List<Section> sections = p.sections().stream()
                .map(s -> new Section(s.type(), s.title(), s.body(), s.buttonLabel(), get(found, s.imageId()),
                        s.imageAlt(), s.imageRight(), s.items(), s.videoUrl(), s.background(), s.enabled()))
                .toList();
        return new Detail(p.id(), BrandOption.of(brand), p.name(), p.slug(), p.sku(), p.categoryId(),
                p.presentation(), p.availability(), p.netContent(), p.description(), p.ingredients(),
                p.directions(), p.warnings(), p.allergens(), p.goalIds(), images, p.status(), p.wasPublished(),
                text(p.basePrice()), text(p.price()), p.summary(), sections, p.version());
    }

    List<PublicCard> cards(List<Row> rows, Collection<BrandInfo> brands) {
        Map<UUID, MediaAsset> images = images(rows);
        Map<UUID, BrandInfo> byId = byId(brands);
        return rows.stream().map(r -> {
            MediaAsset image = get(images, r.imageId());
            return new PublicCard(r.name(), r.slug(), link(byId.get(r.brandId())), text(r.price()), CURRENCY,
                    r.presentation(), r.netContent(), r.availability(), image == null ? null : image.image(),
                    alt(r.imageAlt(), r.name()));
        }).toList();
    }

    PublicDetail publicDetail(Product p, BrandInfo brand, List<Link> categories,
            List<WellnessGoalService.PublicGoal> goals, List<PublicCard> related) {
        Map<UUID, MediaAsset> found = images(p);
        List<PublicPhoto> photos = p.images().stream().filter(i -> found.containsKey(i.imageId()))
                .map(i -> new PublicPhoto(found.get(i.imageId()).image(), alt(i.alt(), p.name()))).toList();
        List<PublicSection> sections = p.sections().stream().filter(ProductSection::enabled).map(s -> {
            MediaAsset image = get(found, s.imageId());
            return new PublicSection(s.type(), s.title(), s.body(), s.buttonLabel(),
                    image == null ? null : image.image(), s.imageAlt(), s.imageRight(), s.items(), s.videoUrl(),
                    s.background());
        }).toList();
        return new PublicDetail(p.name(), p.slug(), p.sku(), link(brand), categories, goals, text(p.price()),
                CURRENCY, p.availability(), p.presentation(), p.netContent(), p.description(), p.ingredients(),
                p.directions(), p.warnings(), p.allergens(), photos, p.summary(), sections,
                related);
    }

    private Map<UUID, MediaAsset> images(Product p) {
        return media.find(Stream.concat(p.images().stream().map(ProductImage::imageId),
                p.sections().stream().map(ProductSection::imageId).filter(Objects::nonNull)).distinct().toList());
    }

    private Map<UUID, MediaAsset> images(List<Row> rows) {
        return media.find(rows.stream().map(Row::imageId).filter(Objects::nonNull).toList());
    }

    private static MediaAsset get(Map<UUID, MediaAsset> images, UUID id) {
        return id == null ? null : images.get(id);
    }

    private static Map<UUID, BrandInfo> byId(Collection<BrandInfo> brands) {
        return brands.stream().collect(Collectors.toMap(BrandInfo::id, Function.identity()));
    }

    private static Link link(BrandInfo brand) {
        return new Link(brand.name(), brand.slug());
    }

    private static String alt(String alt, String productName) {
        return alt == null ? productName : alt;
    }

    private static String text(BigDecimal amount) {
        return amount == null ? null : amount.toPlainString();
    }
}
