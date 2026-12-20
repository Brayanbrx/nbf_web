package bo.saludplena.bundles;

import bo.saludplena.catalog.Availability;
import bo.saludplena.catalog.ProductDirectory;
import bo.saludplena.catalog.ProductDirectory.ProductInfo;
import bo.saludplena.catalog.PublicationStatus;
import bo.saludplena.media.MediaAsset;
import bo.saludplena.media.MediaService;
import bo.saludplena.shared.slug.SlugRedirects;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Los combos que se ven en la tienda, con su precio y disponibilidad de ahora. Un combo publicado desaparece si
 * alguno de sus productos no se ve: mostrarlo revelaría un producto oculto y no se podría entregar.
 */
@Service
public class BundleDirectory {

    /** @param quantity unidades en cada combo */
    public record Component(ProductInfo product, int quantity) {
    }

    /**
     * @param price         en bolivianos
     * @param separatePrice lo que costarían sus productos comprados uno por uno
     */
    public record BundleInfo(UUID id, String slug, String sku, String name, String description, BigDecimal price,
            BigDecimal separatePrice, Availability availability, List<Photo> photos, List<Component> components) {
    }

    public record Photo(bo.saludplena.media.MediaImage image, String alt) {
    }

    static final String REDIRECT_TYPE = "BUNDLE";
    static final BigDecimal MAX_PRICE = new BigDecimal("9999999.99");

    private final BundleRepository bundles;
    private final ProductDirectory products;
    private final MediaService media;
    private final SlugRedirects redirects;

    BundleDirectory(BundleRepository bundles, ProductDirectory products, MediaService media,
            SlugRedirects redirects) {
        this.bundles = bundles;
        this.products = products;
        this.media = media;
        this.redirects = redirects;
    }

    /** Todos, del más nuevo al más antiguo. Son pocas decenas. */
    @Transactional(readOnly = true)
    public List<BundleInfo> visible() {
        return resolve(bundles.findByStatus(PublicationStatus.PUBLISHED));
    }

    /** Por la dirección pedida, que puede ser una antigua. Lo que no se ve en la tienda no aparece. */
    @Transactional(readOnly = true)
    public Map<String, BundleInfo> findBySlugs(Collection<String> slugs) {
        if (slugs.isEmpty()) {
            return Map.of();
        }
        Map<String, UUID> ids = new HashMap<>();
        bundles.findBySlugs(slugs).forEach(bundle -> ids.put(bundle.slug(), bundle.id()));
        for (String slug : slugs) {
            if (!ids.containsKey(slug)) {
                redirects.resolve(REDIRECT_TYPE, slug).ifPresent(id -> ids.put(slug, id));
            }
        }
        Map<UUID, BundleInfo> found = findByIds(ids.values());
        Map<String, BundleInfo> result = new HashMap<>();
        ids.forEach((slug, id) -> {
            if (found.containsKey(id)) {
                result.put(slug, found.get(id));
            }
        });
        return result;
    }

    @Transactional(readOnly = true)
    public Map<UUID, BundleInfo> findByIds(Collection<UUID> ids) {
        Map<UUID, BundleInfo> result = new HashMap<>();
        if (!ids.isEmpty()) {
            resolve(bundles.findAllById(ids).stream().filter(b -> b.status() == PublicationStatus.PUBLISHED).toList())
                    .forEach(info -> result.put(info.id(), info));
        }
        return result;
    }

    private List<BundleInfo> resolve(List<Bundle> published) {
        Map<UUID, ProductInfo> visible = products.findByIds(published.stream()
                .flatMap(bundle -> bundle.items().stream()).map(BundleItem::productId).distinct().toList());
        Map<UUID, MediaAsset> images = media.find(published.stream()
                .flatMap(bundle -> bundle.images().stream()).map(BundleImage::imageId).toList());
        List<BundleInfo> result = new ArrayList<>();
        for (Bundle bundle : published) {
            if (bundle.items().isEmpty()
                    || !bundle.items().stream().allMatch(item -> visible.containsKey(item.productId()))) {
                continue;
            }
            List<Component> components = bundle.items().stream()
                    .map(item -> new Component(visible.get(item.productId()), item.quantity())).toList();
            BigDecimal sum = components.stream()
                    .map(c -> c.product().price().multiply(BigDecimal.valueOf(c.quantity())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal price = bundle.priceFrom(sum);
            // Un tipo de cambio nuevo puede llevar la suma más allá de lo que admite un precio.
            if (price.compareTo(MAX_PRICE) > 0) {
                continue;
            }
            result.add(new BundleInfo(bundle.id(), bundle.slug(), bundle.sku(), bundle.name(), bundle.description(),
                    price, sum, availability(components.stream().map(c -> c.product().availability()).toList()),
                    bundle.images().stream().filter(i -> images.containsKey(i.imageId()))
                            .map(i -> new Photo(images.get(i.imageId()).image(),
                                    i.alt() == null ? bundle.name() : i.alt())).toList(),
                    components));
        }
        return result;
    }

    /** Agotado si falta algo; a pedido si hay que conseguir algo. */
    static Availability availability(Collection<Availability> components) {
        if (components.contains(Availability.OUT_OF_STOCK)) {
            return Availability.OUT_OF_STOCK;
        }
        return components.contains(Availability.ON_REQUEST) ? Availability.ON_REQUEST : Availability.AVAILABLE;
    }
}
