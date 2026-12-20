package bo.saludplena.catalog;

import bo.saludplena.audit.AuditService;
import bo.saludplena.brands.BrandDirectory;
import bo.saludplena.brands.BrandDirectory.BrandInfo;
import bo.saludplena.brands.BrandStatus;
import bo.saludplena.catalog.ProductSearchRepository.Filter;
import bo.saludplena.catalog.ProductSearchRepository.Sort;
import bo.saludplena.media.MediaPurpose;
import bo.saludplena.media.MediaService;
import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.shared.YoutubeLink;
import bo.saludplena.shared.slug.SlugRedirects;
import bo.saludplena.shared.web.ApiException;
import bo.saludplena.shared.web.PageResponse;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Gestión de productos desde el panel. Nada se borra: se archiva (los pedidos los seguirán citando). */
@Service
class ProductService {

    record Options(List<ProductViews.BrandOption> brands, List<CategoryService.CategoryView> categories,
            List<WellnessGoalService.GoalView> goals) {
    }

    static final String REDIRECT_TYPE = "PRODUCT";
    private static final UUID NONE = new UUID(0, 0);
    static final Pattern SKU = Pattern.compile("[A-Z0-9][A-Z0-9._/-]{0,39}");

    private final ProductRepository products;
    private final ProductSearchRepository search;
    private final SearchTerms terms;
    private final ProductPricing pricing;
    private final ProductViews views;
    private final CategoryRepository categories;
    private final WellnessGoalRepository goals;
    private final BrandDirectory brands;
    private final MediaService media;
    private final SlugRedirects redirects;
    private final AuditService audit;

    ProductService(ProductRepository products, ProductSearchRepository search, SearchTerms terms,
            ProductPricing pricing, ProductViews views, CategoryRepository categories, WellnessGoalRepository goals,
            BrandDirectory brands, MediaService media, SlugRedirects redirects, AuditService audit) {
        this.products = products;
        this.search = search;
        this.terms = terms;
        this.pricing = pricing;
        this.views = views;
        this.categories = categories;
        this.goals = goals;
        this.brands = brands;
        this.media = media;
        this.redirects = redirects;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public PageResponse<ProductViews.Summary> page(String query, UUID brandId, UUID categoryId,
            PublicationStatus status, Availability availability, int page, int size) {
        int safePage = PageResponse.clampPage(page);
        int safeSize = PageResponse.clampSize(size);
        List<BrandInfo> all = brands.all();
        List<Category> tree = categories.findAllSorted();
        Filter filter = new Filter(terms.parse(query, all, tree), brandId == null ? null : Set.of(brandId),
                categoryId == null ? null : SearchTerms.withDescendants(tree, Set.of(categoryId)), null, null,
                availability == null ? null : Set.of(availability), null, null, status);
        return new PageResponse<>(views.summaries(search.find(filter, Sort.NAME, safePage, safeSize), all),
                safePage, safeSize, search.count(filter));
    }

    /** Lo que necesitan los formularios, para no exigir además los permisos de marcas y categorías. */
    @Transactional(readOnly = true)
    public Options options() {
        return new Options(brands.all().stream().map(ProductViews.BrandOption::of).toList(),
                categories.findAllSorted().stream().map(CategoryService.CategoryView::of).toList(),
                goals.findAllSorted().stream().map(WellnessGoalService.GoalView::of).toList());
    }

    @Transactional(readOnly = true)
    public ProductViews.Detail get(UUID id) {
        return view(find(id));
    }

    @Transactional
    public ProductViews.Detail create(UUID brandId, String name, String slug, String sku, BigDecimal basePrice) {
        BrandInfo brand = brands.find(brandId)
                .orElseThrow(() -> ApiException.invalidField("brandId", "La marca no existe."));
        if (brand.status() == BrandStatus.ARCHIVED) {
            throw ApiException.invalidField("brandId", "La marca está archivada.");
        }
        String code = normalizedSku(sku);
        requireFree(brandId, slug, code, NONE);
        BigDecimal price = null;
        if (basePrice != null) {
            if (!CurrentPrincipal.permissions().contains("products.price.update")) {
                throw ApiException.forbidden("FORBIDDEN", "No tienes permiso para fijar precios.");
            }
            price = pricing.priceFor(brandId, basePrice);
        }
        Product product = products.saveAndFlush(new Product(brandId, name.strip(), slug, code, basePrice, price));
        Map<String, Object> data = new LinkedHashMap<>(Map.of("name", product.name(), "brand", brand.name(),
                "sku", code));
        if (price != null) {
            data.put("basePrice", basePrice.toPlainString());
            data.put("price", price.toPlainString());
        }
        audit.record("product.created", "product", product.id(), data);
        return views.detail(product, brand);
    }

    @Transactional
    public ProductViews.Detail update(UUID id, ProductContent input, int version) {
        Product product = find(id, version);
        ProductContent content = clean(input);
        requireFree(product.brandId(), content.slug(), content.sku(), id);
        if (content.categoryId() != null) {
            requireActiveCategory(content.categoryId(), product.categoryId());
        }
        if (goals.findAllById(content.goalIds()).size() != content.goalIds().size()) {
            throw ApiException.invalidField("goalIds", "Uno de los objetivos no existe.");
        }
        requireImages(content.images());
        if (product.status() == PublicationStatus.PUBLISHED) {
            if (content.categoryId() == null) {
                throw ApiException.invalidField("categoryId", "Un producto publicado necesita categoría.");
            }
            if (content.images().isEmpty()) {
                throw ApiException.invalidField("images", "Un producto publicado necesita al menos una foto.");
            }
        }
        Map<String, Object> changes = new LinkedHashMap<>();
        change(changes, "name", product.name(), content.name());
        change(changes, "slug", product.slug(), content.slug());
        change(changes, "sku", product.sku(), content.sku());
        change(changes, "categoryId", product.categoryId(), content.categoryId());
        change(changes, "availability", product.availability(), content.availability());
        if (product.wasPublished() && !product.slug().equals(content.slug())) {
            redirects.record(REDIRECT_TYPE, id, product.slug(), content.slug());
        }
        product.edit(content);
        return saved(product, "product.updated", changes);
    }

    @Transactional
    public ProductViews.Detail updatePage(UUID id, String summary, List<ProductSection> input, int version) {
        Product product = find(id, version);
        List<ProductSection> sections = new ArrayList<>();
        ProductSection questions = null;
        for (int i = 0; i < input.size(); i++) {
            ProductSection section = cleanSection(input.get(i), "sections[" + i + "].");
            if (section.type() != ProductSection.Type.FAQ) {
                sections.add(section);
            } else if (questions == null) {
                questions = section;
            } else {
                throw ApiException.invalidField("sections[" + i + "].type", "Reúne las preguntas en una sola sección.");
            }
        }
        if (questions != null) {
            sections.add(questions);
        }
        product.editPage(blankToNull(summary), sections);
        return saved(product, "product.page_updated",
                Map.of("sections", sections.stream().map(s -> s.type().name()).toList()));
    }

    /** Guarda solo lo que usa cada tipo: un dato que no se ve no debe quedar escondido. */
    private ProductSection cleanSection(ProductSection s, String field) {
        ProductSection.Type type = s.type();
        boolean video = type == ProductSection.Type.VIDEO;
        boolean story = type == ProductSection.Type.STORY;
        boolean faq = type == ProductSection.Type.FAQ;
        if (!faq) {
            require(s.title(), field + "title");
        }
        if (story) {
            require(s.body(), field + "body");
        }
        if (type.isList() && s.items().isEmpty()) {
            throw ApiException.invalidField(field + "items", "Añade al menos un elemento.");
        }
        String videoUrl = null;
        if (video) {
            require(s.videoUrl(), field + "videoUrl");
            videoUrl = YoutubeLink.canonical(s.videoUrl()).orElseThrow(() -> ApiException.invalidField(
                    field + "videoUrl", "Pega el enlace de un video de YouTube, no el de un canal o una lista."));
        }
        UUID image = story || video ? s.imageId() : null;
        media.requirePurpose(image, MediaPurpose.PRODUCT, field + "desktopImageId");
        // La carátula del video es decorativa: el botón ya dice qué se reproduce.
        if (story && image != null) {
            require(s.imageAlt(), field + "imageAlt");
        }
        List<ProductSection.Item> items = type.isList()
                ? s.items().stream().map(i -> new ProductSection.Item(i.question().strip(), i.answer().strip())).toList()
                : List.of();
        return new ProductSection(type, blankToNull(s.title()), faq ? null : blankToNull(s.body()),
                type == ProductSection.Type.CONTACT ? blankToNull(s.buttonLabel()) : null, image,
                story && image != null ? s.imageAlt().strip() : null, story && image != null && s.imageRight(), items,
                videoUrl, s.background(), s.enabled());
    }

    private static void require(String value, String field) {
        if (value == null || value.isBlank()) {
            throw ApiException.invalidField(field, "Completa este campo.");
        }
    }

    @Transactional
    public ProductViews.Detail changePrice(UUID id, BigDecimal basePrice, int version) {
        Product product = find(id, version);
        BigDecimal price = pricing.priceFor(product.brandId(), basePrice);
        Map<String, Object> changes = new LinkedHashMap<>();
        change(changes, "basePrice", text(product.basePrice()), basePrice.toPlainString());
        change(changes, "price", text(product.price()), price.toPlainString());
        product.changePrice(basePrice, price);
        return saved(product, "product.price_changed", changes);
    }

    /** La marca puede estar en borrador: el producto no se verá hasta que se publique la marca. */
    @Transactional
    public ProductViews.Detail publish(UUID id, int version) {
        Product product = find(id, version);
        requireStatus(product, Set.of(PublicationStatus.DRAFT), "Solo se publica un producto en borrador.");
        List<Map<String, String>> missing = new ArrayList<>();
        categories.lockTreeShared();
        if (product.categoryId() == null || !categories.findById(product.categoryId()).orElseThrow().active()) {
            missing.add(Map.of("field", "categoryId", "message", "Elige una categoría activa."));
        }
        if (product.price() == null) {
            missing.add(Map.of("field", "basePrice", "message", "Escribe el precio."));
        }
        if (product.images().isEmpty()) {
            missing.add(Map.of("field", "images", "message", "Sube al menos una foto."));
        }
        if (brand(product).status() == BrandStatus.ARCHIVED) {
            missing.add(Map.of("field", "brandId", "message", "Recupera la marca: está archivada."));
        }
        if (!missing.isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "NOT_READY_TO_PUBLISH",
                    "Faltan datos para publicar el producto.", missing);
        }
        return changeStatus(product, PublicationStatus.PUBLISHED, "product.published");
    }

    @Transactional
    public ProductViews.Detail unpublish(UUID id, int version) {
        Product product = find(id, version);
        requireStatus(product, Set.of(PublicationStatus.PUBLISHED), "El producto no está publicado.");
        return changeStatus(product, PublicationStatus.DRAFT, "product.unpublished");
    }

    @Transactional
    public ProductViews.Detail archive(UUID id, int version) {
        Product product = find(id, version);
        requireStatus(product, Set.of(PublicationStatus.DRAFT, PublicationStatus.PUBLISHED),
                "El producto ya está archivado.");
        return changeStatus(product, PublicationStatus.ARCHIVED, "product.archived");
    }

    @Transactional
    public ProductViews.Detail restore(UUID id, int version) {
        Product product = find(id, version);
        requireStatus(product, Set.of(PublicationStatus.ARCHIVED), "El producto no está archivado.");
        return changeStatus(product, PublicationStatus.DRAFT, "product.restored");
    }

    @Transactional(readOnly = true)
    public List<ProductViews.Summary> featured(UUID brandId) {
        BrandInfo brand = brands.find(brandId).orElseThrow(ApiException::notFound);
        return views.summaries(search.featured(brandId, false), List.of(brand));
    }

    /** Se pueden elegir borradores: la tienda solo muestra los publicados. */
    @Transactional
    public List<ProductViews.Summary> updateFeatured(UUID brandId, List<UUID> productIds) {
        brands.find(brandId).orElseThrow(ApiException::notFound);
        List<Product> chosen = products.findAllById(productIds);
        if (new HashSet<>(productIds).size() != productIds.size() || chosen.size() != productIds.size()
                || chosen.stream().anyMatch(p -> !p.brandId().equals(brandId)
                        || p.status() == PublicationStatus.ARCHIVED)) {
            throw ApiException.invalidField("productIds",
                    "Elige productos distintos de esta marca que no estén archivados.");
        }
        // Dos cambios a la vez se aplican uno detrás de otro.
        brands.lockExchangeRate(brandId);
        search.replaceFeatured(brandId, productIds);
        audit.record("brand.featured_updated", "brand", brandId, Map.of("products", productIds.size()));
        return featured(brandId);
    }

    private ProductContent clean(ProductContent c) {
        return new ProductContent(c.name().strip(), c.slug(), normalizedSku(c.sku()), c.categoryId(),
                c.presentation(), c.availability(), blankToNull(c.netContent()), blankToNull(c.description()),
                blankToNull(c.ingredients()), blankToNull(c.directions()), blankToNull(c.warnings()),
                blankToNull(c.allergens()), c.goalIds(),
                c.images().stream().map(i -> new ProductImage(i.imageId(), blankToNull(i.alt()))).toList());
    }

    private static String normalizedSku(String sku) {
        String code = sku.strip().toUpperCase(Locale.ROOT);
        if (!SKU.matcher(code).matches()) {
            throw ApiException.invalidField("sku", "Usa hasta 40 letras sin tilde, números, puntos, guiones o barras.");
        }
        return code;
    }

    private void requireFree(UUID brandId, String slug, String sku, UUID id) {
        if (products.existsBySku(brandId, sku, id)) {
            throw ApiException.invalidField("sku", "Otro producto de esta marca ya usa ese código.");
        }
        boolean redirected = redirects.resolve(REDIRECT_TYPE, slug).filter(owner -> !owner.equals(id)).isPresent();
        if (redirected || products.existsBySlug(slug, id)) {
            throw ApiException.invalidField("slug", "Esa dirección ya se usa o se usó en otro producto.");
        }
    }

    /** El bloqueo impide que la categoría se desactive mientras se le asigna este producto. */
    private void requireActiveCategory(UUID categoryId, UUID current) {
        categories.lockTreeShared();
        Category category = categories.findById(categoryId)
                .orElseThrow(() -> ApiException.invalidField("categoryId", "La categoría no existe."));
        if (!category.active() && !categoryId.equals(current)) {
            throw ApiException.invalidField("categoryId", "La categoría está desactivada.");
        }
    }

    private void requireImages(List<ProductImage> images) {
        Set<UUID> seen = new HashSet<>();
        for (int i = 0; i < images.size(); i++) {
            UUID imageId = images.get(i).imageId();
            if (!seen.add(imageId)) {
                throw ApiException.invalidField("images[" + i + "].imageId", "Esta foto está repetida.");
            }
            media.requirePurpose(imageId, MediaPurpose.PRODUCT, "images[" + i + "].imageId");
        }
    }

    private ProductViews.Detail changeStatus(Product product, PublicationStatus status, String action) {
        PublicationStatus previous = product.status();
        product.changeStatus(status);
        return saved(product, action, Map.of("status", Map.of("before", previous.name(), "after", status.name())));
    }

    private ProductViews.Detail saved(Product product, String action, Map<String, ?> changes) {
        products.flush();
        audit.record(action, "product", product.id(), changes);
        return view(product);
    }

    private ProductViews.Detail view(Product product) {
        return views.detail(product, brand(product));
    }

    private BrandInfo brand(Product product) {
        return brands.find(product.brandId()).orElseThrow();
    }

    private Product find(UUID id, int version) {
        Product product = find(id);
        requireVersion(product, version);
        return product;
    }

    private Product find(UUID id) {
        return products.findById(id).orElseThrow(ApiException::notFound);
    }

    private static void requireVersion(Product product, int version) {
        if (product.version() != version) {
            throw ApiException.staleVersion();
        }
    }

    private static void requireStatus(Product product, Set<PublicationStatus> expected, String message) {
        if (!expected.contains(product.status())) {
            throw ApiException.conflict("INVALID_STATUS", message);
        }
    }

    private static void change(Map<String, Object> changes, String field, Object before, Object after) {
        if (!Objects.equals(before, after)) {
            changes.put(field, Map.of("before", String.valueOf(before), "after", String.valueOf(after)));
        }
    }

    private static String text(BigDecimal amount) {
        return amount == null ? null : amount.toPlainString();
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
