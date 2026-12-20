package bo.saludplena.catalog;

import bo.saludplena.brands.BrandDirectory;
import bo.saludplena.brands.BrandDirectory.BrandInfo;
import bo.saludplena.catalog.ProductSearchRepository.Row;
import bo.saludplena.media.MediaAsset;
import bo.saludplena.media.MediaImage;
import bo.saludplena.shared.slug.SlugRedirects;
import java.math.BigDecimal;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Los productos que se pueden ver en la tienda, para los módulos que los venden. */
@Service
public class ProductDirectory {

    /** @param price en bolivianos */
    public record ProductInfo(UUID id, String slug, String sku, String name, UUID brandId, String brandName,
            String brandSlug, String netContent, BigDecimal price, Availability availability, MediaImage image,
            String imageAlt) {
    }

    /**
     * Cualquier producto, para el panel.
     *
     * @param price   en bolivianos; {@code null} si todavía no tiene
     * @param visible está publicado y su marca también
     */
    public record ProductState(UUID id, String name, String sku, String brandName, PublicationStatus status,
            Availability availability, BigDecimal price, boolean visible, MediaAsset image) {
    }

    private final ProductSearchRepository search;
    private final ProductViews views;
    private final BrandDirectory brands;
    private final SlugRedirects redirects;

    ProductDirectory(ProductSearchRepository search, ProductViews views, BrandDirectory brands,
            SlugRedirects redirects) {
        this.search = search;
        this.views = views;
        this.brands = brands;
        this.redirects = redirects;
    }

    @Transactional(readOnly = true)
    public long countPublished() {
        return search.countPublished(brands.published().stream().map(BrandInfo::id).toList());
    }

    @Transactional(readOnly = true)
    public Map<UUID, ProductState> states(Collection<UUID> ids) {
        List<BrandInfo> all = brands.all();
        Map<UUID, BrandInfo> byId = new HashMap<>();
        all.forEach(brand -> byId.put(brand.id(), brand));
        List<Row> rows = search.byIds(ids);
        List<ProductViews.Summary> summaries = views.summaries(rows, all);
        Map<UUID, ProductState> result = new HashMap<>();
        for (int i = 0; i < rows.size(); i++) {
            Row row = rows.get(i);
            BrandInfo brand = byId.get(row.brandId());
            result.put(row.id(), new ProductState(row.id(), row.name(), row.sku(), brand.name(), row.status(),
                    row.availability(), row.price(),
                    row.status() == PublicationStatus.PUBLISHED && brand.published(), summaries.get(i).image()));
        }
        return result;
    }

    /** Por la dirección pedida, que puede ser una antigua. Lo que no está publicado no aparece. */
    @Transactional(readOnly = true)
    public Map<String, ProductInfo> findBySlugs(Collection<String> slugs) {
        Map<String, UUID> ids = new HashMap<>(search.idsBySlug(slugs));
        for (String slug : slugs) {
            if (!ids.containsKey(slug)) {
                redirects.resolve(ProductService.REDIRECT_TYPE, slug).ifPresent(id -> ids.put(slug, id));
            }
        }
        Map<UUID, ProductInfo> found = findByIds(ids.values());
        Map<String, ProductInfo> result = new HashMap<>();
        ids.forEach((slug, id) -> {
            if (found.containsKey(id)) {
                result.put(slug, found.get(id));
            }
        });
        return result;
    }

    @Transactional(readOnly = true)
    public Map<UUID, ProductInfo> findByIds(Collection<UUID> ids) {
        List<BrandInfo> visible = brands.published();
        List<Row> rows = search.published(ids, visible.stream().map(BrandInfo::id).toList());
        List<ProductViews.PublicCard> cards = views.cards(rows, visible);
        Map<UUID, ProductInfo> result = new HashMap<>();
        for (int i = 0; i < rows.size(); i++) {
            Row row = rows.get(i);
            ProductViews.PublicCard card = cards.get(i);
            result.put(row.id(), new ProductInfo(row.id(), row.slug(), row.sku(), row.name(), row.brandId(),
                    card.brand().name(), card.brand().slug(), row.netContent(), row.price(), row.availability(),
                    card.image(), card.imageAlt()));
        }
        return result;
    }
}
