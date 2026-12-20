package bo.saludplena.brands;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.PrimaryKeyJoinColumn;
import jakarta.persistence.SecondaryTable;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Marca con su tema y sus secciones: se versionan juntos, así dos personas no se pisan los cambios. */
@Entity
@Table(name = "brands")
@SecondaryTable(name = "brand_themes", pkJoinColumns = @PrimaryKeyJoinColumn(name = "brand_id"))
class Brand {

    @Id
    private UUID id;
    private String name;
    private String slug;
    private String tagline;
    private String description;
    @Column(name = "logo_asset_id")
    private UUID logoId;
    @Enumerated(EnumType.STRING)
    private BrandStatus status;
    @Column(name = "sort_order")
    private int sortOrder;
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "price_currency", updatable = false, length = 3)
    private PriceCurrency priceCurrency;
    @Column(name = "exchange_rate")
    private BigDecimal exchangeRate;
    @Column(name = "exchange_rate_updated_at")
    private Instant exchangeRateUpdatedAt;
    @Column(name = "first_published_at")
    private Instant firstPublishedAt;
    @Embedded
    private BrandTheme theme;
    @ElementCollection
    @CollectionTable(name = "brand_sections", joinColumns = @JoinColumn(name = "brand_id"))
    @OrderColumn(name = "sort_order")
    private List<BrandSection> sections = new ArrayList<>();
    @Version
    private Integer version;
    @Column(name = "created_at", updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at")
    private Instant updatedAt;

    protected Brand() {
    }

    Brand(String name, String slug, int sortOrder, PriceCurrency priceCurrency, BigDecimal exchangeRate) {
        this.id = UUID.randomUUID();
        this.name = name;
        this.slug = slug;
        this.status = BrandStatus.DRAFT;
        this.sortOrder = sortOrder;
        this.priceCurrency = priceCurrency;
        this.exchangeRate = exchangeRate;
        this.theme = BrandTheme.initial();
        this.createdAt = Instant.now();
        this.updatedAt = createdAt;
        this.exchangeRateUpdatedAt = createdAt;
    }

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    void edit(String newName, String newSlug, String newTagline, String newDescription, UUID newLogoId) {
        this.name = newName;
        this.slug = newSlug;
        this.tagline = newTagline;
        this.description = newDescription;
        this.logoId = newLogoId;
    }

    void changeTheme(BrandTheme newTheme) {
        this.theme = newTheme;
    }

    void replaceSections(List<BrandSection> newSections) {
        sections.clear();
        sections.addAll(newSections);
        touch();
    }

    void changeStatus(BrandStatus newStatus) {
        this.status = newStatus;
        if (newStatus == BrandStatus.PUBLISHED && firstPublishedAt == null) {
            this.firstPublishedAt = Instant.now();
        }
    }

    void changeExchangeRate(BigDecimal newRate) {
        this.exchangeRate = newRate;
        this.exchangeRateUpdatedAt = Instant.now();
    }

    UUID id() {
        return id;
    }

    String name() {
        return name;
    }

    String slug() {
        return slug;
    }

    String tagline() {
        return tagline;
    }

    String description() {
        return description;
    }

    UUID logoId() {
        return logoId;
    }

    BrandStatus status() {
        return status;
    }

    PriceCurrency priceCurrency() {
        return priceCurrency;
    }

    BigDecimal exchangeRate() {
        return exchangeRate;
    }

    Instant exchangeRateUpdatedAt() {
        return exchangeRateUpdatedAt;
    }

    boolean wasPublished() {
        return firstPublishedAt != null;
    }

    BrandTheme theme() {
        return theme;
    }

    List<BrandSection> sections() {
        return List.copyOf(sections);
    }

    int version() {
        return version;
    }
}
