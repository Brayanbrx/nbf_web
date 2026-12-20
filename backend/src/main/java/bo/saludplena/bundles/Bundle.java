package bo.saludplena.bundles;

import bo.saludplena.catalog.PublicationStatus;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.BatchSize;

/** Combo. No tiene marca, precio de suma ni disponibilidad propios: salen de sus productos al consultarlo. */
@Entity
@Table(name = "bundles")
class Bundle {

    record Content(String name, String slug, String sku, String description, List<BundleItem> items,
            List<BundleImage> images) {
    }

    @Id
    private UUID id;
    private String sku;
    private String slug;
    private String name;
    private String description;
    @Enumerated(EnumType.STRING)
    @Column(name = "publication_status")
    private PublicationStatus status;
    @Enumerated(EnumType.STRING)
    @Column(name = "pricing_mode")
    private PricingMode pricingMode;
    @Column(name = "fixed_price")
    private BigDecimal fixedPrice;
    @Column(name = "first_published_at")
    private Instant firstPublishedAt;
    @ElementCollection
    @CollectionTable(name = "bundle_items", joinColumns = @JoinColumn(name = "bundle_id"))
    @OrderColumn(name = "sort_order")
    @BatchSize(size = 100)
    private List<BundleItem> items = new ArrayList<>();
    @ElementCollection
    @CollectionTable(name = "bundle_images", joinColumns = @JoinColumn(name = "bundle_id"))
    @OrderColumn(name = "sort_order")
    @BatchSize(size = 100)
    private List<BundleImage> images = new ArrayList<>();
    @Version
    private Integer version;
    @Column(name = "created_at", updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at")
    private Instant updatedAt;

    protected Bundle() {
    }

    Bundle(String name, String slug, String sku) {
        this.id = UUID.randomUUID();
        this.name = name;
        this.slug = slug;
        this.sku = sku;
        this.status = PublicationStatus.DRAFT;
        this.pricingMode = PricingMode.SUM_OF_ITEMS;
        this.createdAt = Instant.now();
        this.updatedAt = createdAt;
    }

    void edit(Content content) {
        name = content.name();
        slug = content.slug();
        sku = content.sku();
        description = content.description();
        if (!items.equals(content.items())) {
            items.clear();
            items.addAll(content.items());
        }
        if (!images.equals(content.images())) {
            images.clear();
            images.addAll(content.images());
        }
        // También cuando solo cambia la composición: así sube la versión.
        updatedAt = Instant.now();
    }

    void changePrice(PricingMode mode, BigDecimal newFixedPrice) {
        pricingMode = mode;
        fixedPrice = newFixedPrice;
        updatedAt = Instant.now();
    }

    void changeStatus(PublicationStatus newStatus) {
        status = newStatus;
        updatedAt = Instant.now();
        if (newStatus == PublicationStatus.PUBLISHED && firstPublishedAt == null) {
            firstPublishedAt = updatedAt;
        }
    }

    /** @param sum lo que cuestan sus productos por separado */
    BigDecimal priceFrom(BigDecimal sum) {
        return pricingMode == PricingMode.FIXED_PRICE ? fixedPrice : sum;
    }

    UUID id() {
        return id;
    }

    String sku() {
        return sku;
    }

    String slug() {
        return slug;
    }

    String name() {
        return name;
    }

    String description() {
        return description;
    }

    PublicationStatus status() {
        return status;
    }

    PricingMode pricingMode() {
        return pricingMode;
    }

    BigDecimal fixedPrice() {
        return fixedPrice;
    }

    Instant firstPublishedAt() {
        return firstPublishedAt;
    }

    List<BundleItem> items() {
        return List.copyOf(items);
    }

    List<BundleImage> images() {
        return List.copyOf(images);
    }

    int version() {
        return version;
    }
}
