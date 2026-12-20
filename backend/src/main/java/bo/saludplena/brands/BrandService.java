package bo.saludplena.brands;

import bo.saludplena.audit.AuditService;
import bo.saludplena.brands.BrandSection.Faq;
import bo.saludplena.brands.ExchangeRateRepository.RateChange;
import bo.saludplena.media.MediaPurpose;
import bo.saludplena.media.MediaService;
import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.security.SessionPrincipal;
import bo.saludplena.shared.YoutubeLink;
import bo.saludplena.shared.slug.SlugRedirects;
import bo.saludplena.shared.web.ApiException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Gestión de marcas. La moneda se elige al crear la marca y no cambia en V1 (ADR-0007). */
@Service
class BrandService {

    record RatePreview(String currentRate, String newRate, String variationPercent, boolean requiresConfirmation,
            List<BrandProducts.PriceChange> products, List<BrandOrders.PendingOrder> pendingOrders) {
    }

    private static final String REDIRECT_TYPE = "BRAND";
    private static final UUID NONE = new UUID(0, 0);
    private static final BigDecimal LARGE_VARIATION = new BigDecimal("20");
    private static final BigDecimal HUNDRED = new BigDecimal("100");
    private static final int RATE_SCALE = 4;
    private static final int HISTORY_LIMIT = 50;

    private final BrandRepository brands;
    private final ExchangeRateRepository rates;
    private final BrandProducts products;
    private final BrandOrders orders;
    private final BrandViews views;
    private final MediaService media;
    private final SlugRedirects redirects;
    private final AuditService audit;

    BrandService(BrandRepository brands, ExchangeRateRepository rates, BrandProducts products, BrandOrders orders,
            BrandViews views, MediaService media, SlugRedirects redirects, AuditService audit) {
        this.brands = brands;
        this.rates = rates;
        this.products = products;
        this.orders = orders;
        this.views = views;
        this.media = media;
        this.redirects = redirects;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<BrandViews.Summary> list() {
        return views.summaries(brands.findAllSorted());
    }

    @Transactional(readOnly = true)
    public BrandViews.Detail get(UUID id) {
        return views.detail(find(id));
    }

    @Transactional
    public BrandViews.Detail create(String name, String slug, PriceCurrency currency, BigDecimal exchangeRate) {
        BigDecimal rate = initialRate(currency, exchangeRate);
        requireFree(name.strip(), slug, NONE);
        Brand brand = brands.saveAndFlush(new Brand(name.strip(), slug, brands.nextSortOrder(), currency, rate));
        audit.record("brand.created", "brand", brand.id(), Map.of("name", brand.name(),
                "currency", currency.name(), "exchangeRate", rate.toPlainString()));
        return views.detail(brand);
    }

    @Transactional
    public BrandViews.Detail update(UUID id, String name, String slug, String tagline, String description,
            UUID logoId, int version) {
        Brand brand = find(id, version);
        requireFree(name.strip(), slug, id);
        media.requirePurpose(logoId, MediaPurpose.LOGO, "logoId");
        Map<String, Object> changes = new LinkedHashMap<>();
        change(changes, "name", brand.name(), name.strip());
        change(changes, "slug", brand.slug(), slug);
        change(changes, "logoId", String.valueOf(brand.logoId()), String.valueOf(logoId));
        if (brand.wasPublished() && !brand.slug().equals(slug)) {
            redirects.record(REDIRECT_TYPE, id, brand.slug(), slug);
        }
        brand.edit(name.strip(), slug, blankToNull(tagline), blankToNull(description), logoId);
        return saved(brand, "brand.updated", changes);
    }

    @Transactional
    public BrandViews.Detail updateTheme(UUID id, BrandTheme theme, int version) {
        Brand brand = find(id, version);
        media.requirePurpose(theme.faviconId(), MediaPurpose.FAVICON, "faviconId");
        brand.changeTheme(theme);
        return saved(brand, "brand.theme_updated", Map.of("primaryColor", theme.primaryColor(),
                "backgroundColor", theme.backgroundColor(), "textColor", theme.textColor()));
    }

    /** Reemplaza todas las secciones; el orden de la lista es el orden en la landing. */
    @Transactional
    public BrandViews.Detail updateSections(UUID id, List<BrandSection> sections, int version) {
        Brand brand = find(id, version);
        List<BrandSection> clean = new ArrayList<>();
        Map<BrandSection.Type, Integer> seen = new LinkedHashMap<>();
        for (int i = 0; i < sections.size(); i++) {
            BrandSection section = sections.get(i);
            String field = "sections[" + i + "].";
            if (seen.merge(section.type(), 1, Integer::sum) > 1
                    && section.type().single()) {
                throw ApiException.invalidField(field + "type", "Solo puede haber una sección de este tipo.");
            }
            clean.add(cleanSection(id, section, field));
        }
        brand.replaceSections(clean);
        return saved(brand, "brand.sections_updated",
                Map.of("sections", clean.stream().map(s -> s.type().name()).toList()));
    }

    private BrandSection cleanSection(UUID brandId, BrandSection s, String field) {
        BrandSection.Type type = s.type();
        boolean list = type.base() == BrandSection.Type.FAQ;
        boolean banner = type == BrandSection.Type.HERO || type == BrandSection.Type.BANNER;
        boolean video = type == BrandSection.Type.VIDEO;
        boolean spotlight = type == BrandSection.Type.SPOTLIGHT;
        boolean titled = banner || video || type == BrandSection.Type.STORY;
        boolean withImage = titled || spotlight;
        if (titled || type == BrandSection.Type.CONTACT || (list && type != BrandSection.Type.FAQ)) {
            require(s.title(), field + "title");
        }
        if (type == BrandSection.Type.STORY) {
            require(s.body(), field + "body");
        }
        if (list && s.items().isEmpty()) {
            throw ApiException.invalidField(field + "items", "Añade al menos un elemento.");
        }
        String videoUrl = video ? videoUrl(s.videoUrl(), field + "videoUrl") : null;
        String product = spotlight ? blankToNull(s.productSlug()) : null;
        if (product != null && !products.has(brandId, product)) {
            throw ApiException.invalidField(field + "productSlug", "Elige un producto de esta marca.");
        }
        UUID desktop = withImage ? s.desktopImageId() : null;
        UUID mobile = banner ? s.mobileImageId() : null;
        media.requirePurpose(desktop, MediaPurpose.BANNER_DESKTOP, field + "desktopImageId");
        media.requirePurpose(mobile, MediaPurpose.BANNER_MOBILE, field + "mobileImageId");
        // La carátula del video es decorativa: el botón ya dice qué se reproduce.
        if (!video && (desktop != null || mobile != null)) {
            require(s.imageAlt(), field + "imageAlt");
        }
        List<Faq> items = list || spotlight
                ? s.items().stream().map(f -> new Faq(f.question().strip(), f.answer().strip())).toList()
                : List.of();
        return new BrandSection(s.type(), blankToNull(s.title()), type == BrandSection.Type.FAQ ? null : blankToNull(s.body()),
                banner || spotlight || type == BrandSection.Type.CONTACT ? blankToNull(s.buttonLabel()) : null,
                withImage && !video ? blankToNull(s.imageAlt()) : null,
                desktop, mobile, items, s.enabled(), videoUrl, product);
    }

    private static String videoUrl(String link, String field) {
        require(link, field);
        return YoutubeLink.canonical(link).orElseThrow(() -> ApiException.invalidField(field,
                "Pega el enlace de un video de YouTube, no el de un canal o una lista."));
    }

    @Transactional
    public BrandViews.Detail publish(UUID id, int version) {
        Brand brand = find(id, version);
        requireStatus(brand, BrandStatus.DRAFT, "Solo se publica una marca en borrador.");
        List<Map<String, String>> missing = new ArrayList<>();
        if (brand.description() == null) {
            missing.add(Map.of("field", "description", "message", "Escribe la descripción."));
        }
        if (brand.logoId() == null) {
            missing.add(Map.of("field", "logoId", "message", "Sube el logo."));
        }
        if (!missing.isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "NOT_READY_TO_PUBLISH",
                    "Faltan datos para publicar la marca.", missing);
        }
        return changeStatus(brand, BrandStatus.PUBLISHED, "brand.published");
    }

    @Transactional
    public BrandViews.Detail unpublish(UUID id, int version) {
        Brand brand = find(id, version);
        requireStatus(brand, BrandStatus.PUBLISHED, "La marca no está publicada.");
        return changeStatus(brand, BrandStatus.DRAFT, "brand.unpublished");
    }

    @Transactional
    public BrandViews.Detail archive(UUID id, int version) {
        Brand brand = find(id, version);
        requireStatus(brand, BrandStatus.DRAFT, "Retira la marca de la tienda antes de archivarla.");
        return changeStatus(brand, BrandStatus.ARCHIVED, "brand.archived");
    }

    @Transactional
    public BrandViews.Detail restore(UUID id, int version) {
        Brand brand = find(id, version);
        requireStatus(brand, BrandStatus.ARCHIVED, "La marca no está archivada.");
        return changeStatus(brand, BrandStatus.DRAFT, "brand.restored");
    }

    @Transactional
    public void reorder(List<UUID> ids) {
        List<UUID> current = brands.findAllSorted().stream().map(Brand::id).toList();
        if (ids.size() != current.size() || !new HashSet<>(ids).equals(new HashSet<>(current))) {
            throw ApiException.staleVersion();
        }
        for (int i = 0; i < ids.size(); i++) {
            brands.move(ids.get(i), i + 1);
        }
        audit.record("brand.reordered", "brand", "all", Map.of());
    }

    /** Qué pasaría con otro tipo de cambio, con el precio nuevo de cada producto. */
    @Transactional(readOnly = true)
    public RatePreview previewRate(UUID id, BigDecimal newRate) {
        Brand brand = findWithForeignCurrency(id);
        return preview(brand, scaled(newRate));
    }

    @Transactional
    public BrandViews.Detail changeRate(UUID id, BigDecimal newRate, String reason, boolean confirmed, int version) {
        Brand brand = findWithForeignCurrency(id);
        requireVersion(brand, version);
        BigDecimal rate = scaled(newRate);
        BigDecimal previous = brand.exchangeRate();
        if (rate.compareTo(previous) == 0) {
            throw ApiException.invalidField("exchangeRate", "Es el tipo de cambio vigente.");
        }
        RatePreview preview = preview(brand, rate);
        if (preview.requiresConfirmation() && !confirmed) {
            throw ApiException.conflict("LARGE_RATE_CHANGE", "El cambio es de %s %%. Confirma que %s es correcto."
                    .formatted(preview.variationPercent().replace('.', ','), rate.toPlainString().replace('.', ',')));
        }
        brand.changeExchangeRate(rate);
        // Primero se bloquea la marca: un precio que se esté guardando a la vez termina antes o espera.
        brands.flush();
        int changed = products.applyExchangeRate(id, rate);
        SessionPrincipal actor = CurrentPrincipal.get().orElseThrow();
        rates.insert(id, previous, rate, blankToNull(reason), changed, actor.id(), actor.label());
        return saved(brand, "brand.exchange_rate_changed", Map.of(
                "exchangeRate", change(previous.toPlainString(), rate.toPlainString()),
                "variationPercent", preview.variationPercent(), "productsAffected", changed));
    }

    @Transactional(readOnly = true)
    public List<RateChange> rateHistory(UUID id) {
        return rates.findRecent(find(id).id(), HISTORY_LIMIT);
    }

    @Transactional(readOnly = true)
    public List<BrandViews.PublicSummary> published() {
        return views.publicSummaries(brands.findPublished());
    }

    @Transactional(readOnly = true)
    public BrandViews.PublicDetail published(String slug) {
        return brands.findPublishedBySlug(slug)
                .or(() -> redirects.resolve(REDIRECT_TYPE, slug).flatMap(brands::findPublishedById))
                .map(views::publicDetail)
                .orElseThrow(ApiException::notFound);
    }

    private BrandViews.Detail changeStatus(Brand brand, BrandStatus status, String action) {
        BrandStatus previous = brand.status();
        brand.changeStatus(status);
        return saved(brand, action, Map.of("status", change(previous.name(), status.name())));
    }

    private BrandViews.Detail saved(Brand brand, String action, Map<String, ?> changes) {
        brands.flush();
        audit.record(action, "brand", brand.id(), changes);
        return views.detail(brand);
    }

    private RatePreview preview(Brand brand, BigDecimal rate) {
        BigDecimal previous = brand.exchangeRate();
        BigDecimal variation = rate.subtract(previous).abs().multiply(HUNDRED)
                .divide(previous, 2, RoundingMode.HALF_UP);
        return new RatePreview(previous.toPlainString(), rate.toPlainString(), variation.toPlainString(),
                variation.compareTo(LARGE_VARIATION) > 0, products.pricesAt(brand.id(), rate),
                orders.pendingOrders(brand.id()));
    }

    /** Fijar un tipo de cambio exige su permiso también al crear la marca. */
    private static BigDecimal initialRate(PriceCurrency currency, BigDecimal rate) {
        if (currency == PriceCurrency.BOB) {
            return scaled(BigDecimal.ONE);
        }
        if (!CurrentPrincipal.permissions().contains("brands.pricing.update")) {
            throw ApiException.forbidden("FORBIDDEN", "No tienes permiso para fijar el tipo de cambio de una marca.");
        }
        if (rate == null) {
            throw ApiException.invalidField("exchangeRate", "Escribe el tipo de cambio.");
        }
        return scaled(rate);
    }

    private static BigDecimal scaled(BigDecimal rate) {
        return rate.setScale(RATE_SCALE, RoundingMode.UNNECESSARY);
    }

    private Brand findWithForeignCurrency(UUID id) {
        Brand brand = find(id);
        if (brand.priceCurrency() == PriceCurrency.BOB) {
            throw ApiException.conflict("BRAND_USES_BOB", "Los precios de esta marca ya están en bolivianos.");
        }
        return brand;
    }

    private Brand find(UUID id, int version) {
        Brand brand = find(id);
        requireVersion(brand, version);
        return brand;
    }

    private Brand find(UUID id) {
        return brands.findById(id).orElseThrow(ApiException::notFound);
    }

    private static void requireVersion(Brand brand, int version) {
        if (brand.version() != version) {
            throw ApiException.staleVersion();
        }
    }

    private static void requireStatus(Brand brand, BrandStatus expected, String message) {
        if (brand.status() != expected) {
            throw ApiException.conflict("INVALID_STATUS", message);
        }
    }

    private void requireFree(String name, String slug, UUID id) {
        if (brands.existsByName(name, id)) {
            throw ApiException.invalidField("name", "Ya existe una marca con ese nombre.");
        }
        boolean redirected = redirects.resolve(REDIRECT_TYPE, slug).filter(owner -> !owner.equals(id)).isPresent();
        if (redirected || brands.existsBySlug(slug, id)) {
            throw ApiException.invalidField("slug", "Esa dirección ya se usa o se usó en otra marca.");
        }
    }

    private static void require(String value, String field) {
        if (value == null || value.isBlank()) {
            throw ApiException.invalidField(field, "Completa este campo.");
        }
    }

    private static void change(Map<String, Object> changes, String field, String before, String after) {
        if (!before.equals(after)) {
            changes.put(field, change(before, after));
        }
    }

    private static Map<String, String> change(String before, String after) {
        return Map.of("before", before, "after", after);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
