package bo.saludplena.catalog;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Producto de una marca. La marca no cambia: de ella dependen la moneda del precio y el código único. */
@Entity
@Table(name = "products")
class Product {

    @Id
    private UUID id;
    @Column(name = "brand_id", updatable = false)
    private UUID brandId;
    @Column(name = "category_id")
    private UUID categoryId;
    private String sku;
    private String slug;
    private String name;
    @Column(name = "base_price")
    private BigDecimal basePrice;
    private BigDecimal price;
    @Enumerated(EnumType.STRING)
    private Presentation presentation;
    @Column(name = "net_content")
    private String netContent;
    private String description;
    private String ingredients;
    private String directions;
    private String warnings;
    private String allergens;
    @Enumerated(EnumType.STRING)
    @Column(name = "publication_status")
    private PublicationStatus status;
    @Enumerated(EnumType.STRING)
    private Availability availability;
    @Column(name = "first_published_at")
    private Instant firstPublishedAt;
    @ElementCollection
    @CollectionTable(name = "product_images", joinColumns = @JoinColumn(name = "product_id"))
    @OrderColumn(name = "sort_order")
    private List<ProductImage> images = new ArrayList<>();
    /** Frase que acompaña al nombre en la ficha. */
    private String summary;
    @ElementCollection
    @CollectionTable(name = "product_sections", joinColumns = @JoinColumn(name = "product_id"))
    @OrderColumn(name = "sort_order")
    private List<ProductSection> sections = new ArrayList<>();
    @ElementCollection
    @CollectionTable(name = "product_wellness_goals", joinColumns = @JoinColumn(name = "product_id"))
    @Column(name = "wellness_goal_id")
    private Set<UUID> goalIds = new HashSet<>();
    @Version
    private Integer version;
    @Column(name = "created_at", updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at")
    private Instant updatedAt;

    protected Product() {
    }

    Product(UUID brandId, String name, String slug, String sku, BigDecimal basePrice, BigDecimal price) {
        this.id = UUID.randomUUID();
        this.brandId = brandId;
        this.name = name;
        this.slug = slug;
        this.sku = sku;
        this.basePrice = basePrice;
        this.price = price;
        this.presentation = Presentation.OTHER;
        this.status = PublicationStatus.DRAFT;
        // D-12: mientras no se sepa si hay existencias, no se prometen.
        this.availability = Availability.ON_REQUEST;
        this.createdAt = Instant.now();
        this.updatedAt = createdAt;
    }

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    void edit(ProductContent content) {
        this.name = content.name();
        this.slug = content.slug();
        this.sku = content.sku();
        this.categoryId = content.categoryId();
        this.presentation = content.presentation();
        this.availability = content.availability();
        this.netContent = content.netContent();
        this.description = content.description();
        this.ingredients = content.ingredients();
        this.directions = content.directions();
        this.warnings = content.warnings();
        this.allergens = content.allergens();
        if (!images.equals(content.images())) {
            images.clear();
            images.addAll(content.images());
        }
        if (!goalIds.equals(content.goalIds())) {
            goalIds.clear();
            goalIds.addAll(content.goalIds());
        }
        touch();
    }

    void editPage(String newSummary, List<ProductSection> newSections) {
        this.summary = newSummary;
        sections.clear();
        sections.addAll(newSections);
        touch();
    }

    void changePrice(BigDecimal newBasePrice, BigDecimal newPrice) {
        this.basePrice = newBasePrice;
        this.price = newPrice;
    }

    void changeStatus(PublicationStatus newStatus) {
        this.status = newStatus;
        if (newStatus == PublicationStatus.PUBLISHED && firstPublishedAt == null) {
            this.firstPublishedAt = Instant.now();
        }
    }

    UUID id() {
        return id;
    }

    UUID brandId() {
        return brandId;
    }

    UUID categoryId() {
        return categoryId;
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

    BigDecimal basePrice() {
        return basePrice;
    }

    BigDecimal price() {
        return price;
    }

    Presentation presentation() {
        return presentation;
    }

    String netContent() {
        return netContent;
    }

    String description() {
        return description;
    }

    String ingredients() {
        return ingredients;
    }

    String directions() {
        return directions;
    }

    String warnings() {
        return warnings;
    }

    String allergens() {
        return allergens;
    }

    PublicationStatus status() {
        return status;
    }

    Availability availability() {
        return availability;
    }

    boolean wasPublished() {
        return firstPublishedAt != null;
    }

    List<ProductImage> images() {
        return List.copyOf(images);
    }

    String summary() {
        return summary;
    }

    List<ProductSection> sections() {
        return List.copyOf(sections);
    }

    Set<UUID> goalIds() {
        return Set.copyOf(goalIds);
    }

    int version() {
        return version;
    }
}
