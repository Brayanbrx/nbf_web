package bo.saludplena.bundles;

import bo.saludplena.audit.AuditService;
import bo.saludplena.bundles.Bundle.Content;
import bo.saludplena.catalog.Availability;
import bo.saludplena.catalog.ProductDirectory;
import bo.saludplena.catalog.ProductDirectory.ProductState;
import bo.saludplena.catalog.PublicationStatus;
import bo.saludplena.media.MediaAsset;
import bo.saludplena.media.MediaPurpose;
import bo.saludplena.media.MediaService;
import bo.saludplena.shared.slug.SlugRedirects;
import bo.saludplena.shared.web.ApiException;
import bo.saludplena.shared.web.PageResponse;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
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

/** Gestión de combos desde el panel. Nada se borra: se archiva (los pedidos los seguirán citando). */
@Service
class BundleService {

    /** @param visible se ve en la tienda: publicado, y todos sus productos también */
    @io.swagger.v3.oas.annotations.media.Schema(name = "BundleSummary")
    record Summary(UUID id, String name, String slug, String sku, PublicationStatus status, String price,
            Availability availability, boolean visible, int products, MediaAsset image) {
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "BundleItemView")
    record Item(UUID productId, String name, String sku, String brandName, PublicationStatus status,
            Availability availability, String price, boolean visible, MediaAsset image, int quantity) {

        static Item of(ProductState p, int quantity) {
            return new Item(p.id(), p.name(), p.sku(), p.brandName(), p.status(), p.availability(), text(p.price()),
                    p.visible(), p.image(), quantity);
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "BundleImageView")
    record Image(MediaAsset image, String alt) {
    }

    /**
     * @param separatePrice suma de sus productos; {@code null} si alguno todavía no tiene precio
     * @param price         el que se cobra; {@code null} mientras no se pueda calcular
     */
    @io.swagger.v3.oas.annotations.media.Schema(name = "BundleDetail")
    record Detail(UUID id, String name, String slug, String sku, String description, PublicationStatus status,
            boolean wasPublished, PricingMode pricingMode, String fixedPrice, String separatePrice, String price,
            Availability availability, boolean visible, List<Item> items, List<Image> images, int version) {
    }

    private static final UUID NONE = new UUID(0, 0);
    private static final Pattern SKU = Pattern.compile("[A-Z0-9][A-Z0-9._/-]{0,39}");

    private final BundleRepository bundles;
    private final BundleSearchRepository search;
    private final ProductDirectory products;
    private final MediaService media;
    private final SlugRedirects redirects;
    private final AuditService audit;

    BundleService(BundleRepository bundles, BundleSearchRepository search, ProductDirectory products,
            MediaService media, SlugRedirects redirects, AuditService audit) {
        this.bundles = bundles;
        this.search = search;
        this.products = products;
        this.media = media;
        this.redirects = redirects;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public PageResponse<Summary> page(String query, PublicationStatus status, int page, int size) {
        int safePage = PageResponse.clampPage(page);
        int safeSize = PageResponse.clampSize(size);
        String text = query.strip();
        List<UUID> ids = search.find(text, status, safePage, safeSize);
        Map<UUID, Bundle> found = new HashMap<>();
        bundles.findAllById(ids).forEach(bundle -> found.put(bundle.id(), bundle));
        List<Bundle> rows = ids.stream().map(found::get).toList();
        Map<UUID, ProductState> states = products.states(rows.stream().flatMap(b -> b.items().stream())
                .map(BundleItem::productId).toList());
        Map<UUID, MediaAsset> images = media.find(rows.stream().flatMap(b -> b.images().stream().limit(1))
                .map(BundleImage::imageId).toList());
        return new PageResponse<>(rows.stream().map(b -> new Summary(b.id(), b.name(), b.slug(), b.sku(), b.status(),
                text(price(b, states)), availability(b, states), visible(b, states), b.items().size(),
                b.images().isEmpty() ? null : images.get(b.images().getFirst().imageId()))).toList(),
                safePage, safeSize, search.count(text, status));
    }

    @Transactional(readOnly = true)
    public Detail get(UUID id) {
        return view(find(id));
    }

    @Transactional
    public Detail create(String name, String slug, String sku) {
        String code = normalizedSku(sku);
        requireFree(slug, code, NONE);
        Bundle bundle = bundles.saveAndFlush(new Bundle(name.strip(), slug, code));
        audit.record("bundle.created", "bundle", bundle.id(), Map.of("name", bundle.name(), "sku", code));
        return view(bundle);
    }

    @Transactional
    public Detail update(UUID id, Content input, int version) {
        Bundle bundle = find(id, version);
        Content content = new Content(input.name().strip(), input.slug(), normalizedSku(input.sku()),
                blankToNull(input.description()), input.items(),
                input.images().stream().map(i -> new BundleImage(i.imageId(), blankToNull(i.alt()))).toList());
        requireFree(content.slug(), content.sku(), id);
        Map<UUID, ProductState> states = requireItems(content.items());
        requireImages(content.images());
        if (bundle.status() == PublicationStatus.PUBLISHED) {
            requireReady(content.items(), content.images(), states, HttpStatus.BAD_REQUEST, "VALIDATION_ERROR",
                    "Revisa los datos ingresados.");
        }
        Map<String, Object> changes = new LinkedHashMap<>();
        change(changes, "name", bundle.name(), content.name());
        change(changes, "slug", bundle.slug(), content.slug());
        change(changes, "sku", bundle.sku(), content.sku());
        change(changes, "items", describe(bundle.items(), products.states(ids(bundle.items()))),
                describe(content.items(), states));
        if (bundle.firstPublishedAt() != null && !bundle.slug().equals(content.slug())) {
            redirects.record(BundleDirectory.REDIRECT_TYPE, id, bundle.slug(), content.slug());
        }
        bundle.edit(content);
        requireValidPrice(bundle, states);
        return saved(bundle, "bundle.updated", changes);
    }

    /** @param fixedPrice en bolivianos; {@code null} con la suma de los productos */
    @Transactional
    public Detail changePrice(UUID id, PricingMode mode, BigDecimal fixedPrice, int version) {
        Bundle bundle = find(id, version);
        if (mode == PricingMode.FIXED_PRICE && fixedPrice == null) {
            throw ApiException.invalidField("fixedPrice", "Escribe el precio del combo.");
        }
        BigDecimal next = mode == PricingMode.FIXED_PRICE ? fixedPrice.setScale(2) : null;
        Map<String, Object> changes = new LinkedHashMap<>();
        change(changes, "pricingMode", bundle.pricingMode(), mode);
        change(changes, "fixedPrice", text(bundle.fixedPrice()), text(next));
        bundle.changePrice(mode, next);
        requireValidPrice(bundle, products.states(ids(bundle.items())));
        return saved(bundle, "bundle.price_changed", changes);
    }

    @Transactional
    public Detail publish(UUID id, int version) {
        Bundle bundle = find(id, version);
        requireStatus(bundle, Set.of(PublicationStatus.DRAFT), "Solo se publica un combo en borrador.");
        requireReady(bundle.items(), bundle.images(), products.states(ids(bundle.items())), HttpStatus.CONFLICT,
                "NOT_READY_TO_PUBLISH", "Faltan datos para publicar el combo.");
        return changeStatus(bundle, PublicationStatus.PUBLISHED, "bundle.published");
    }

    @Transactional
    public Detail unpublish(UUID id, int version) {
        Bundle bundle = find(id, version);
        requireStatus(bundle, Set.of(PublicationStatus.PUBLISHED), "El combo no está publicado.");
        return changeStatus(bundle, PublicationStatus.DRAFT, "bundle.unpublished");
    }

    @Transactional
    public Detail archive(UUID id, int version) {
        Bundle bundle = find(id, version);
        requireStatus(bundle, Set.of(PublicationStatus.DRAFT, PublicationStatus.PUBLISHED),
                "El combo ya está archivado.");
        return changeStatus(bundle, PublicationStatus.ARCHIVED, "bundle.archived");
    }

    @Transactional
    public Detail restore(UUID id, int version) {
        Bundle bundle = find(id, version);
        requireStatus(bundle, Set.of(PublicationStatus.ARCHIVED), "El combo no está archivado.");
        return changeStatus(bundle, PublicationStatus.DRAFT, "bundle.restored");
    }

    private Map<UUID, ProductState> requireItems(List<BundleItem> items) {
        Map<UUID, ProductState> states = products.states(ids(items));
        Set<UUID> seen = new HashSet<>();
        for (int i = 0; i < items.size(); i++) {
            UUID productId = items.get(i).productId();
            if (!seen.add(productId)) {
                throw ApiException.invalidField("items[" + i + "]", "Este producto está repetido. Cambia su cantidad.");
            }
            if (!states.containsKey(productId)) {
                throw ApiException.invalidField("items[" + i + "]", "El producto no existe.");
            }
        }
        return states;
    }

    private void requireImages(List<BundleImage> images) {
        Set<UUID> seen = new HashSet<>();
        for (int i = 0; i < images.size(); i++) {
            String field = "images[" + i + "].imageId";
            if (!seen.add(images.get(i).imageId())) {
                throw ApiException.invalidField(field, "Esta foto está repetida.");
            }
            media.requirePurpose(images.get(i).imageId(), MediaPurpose.PRODUCT, field);
        }
    }

    /** Lo que necesita un combo para verse en la tienda. Un producto visible ya tiene precio. */
    private static void requireReady(List<BundleItem> items, List<BundleImage> images,
            Map<UUID, ProductState> states, HttpStatus status, String code, String detail) {
        List<Map<String, String>> missing = new ArrayList<>();
        if (items.isEmpty()) {
            missing.add(Map.of("field", "items", "message", "Agrega al menos un producto."));
        }
        for (int i = 0; i < items.size(); i++) {
            ProductState product = states.get(items.get(i).productId());
            if (!product.visible()) {
                missing.add(Map.of("field", "items[" + i + "]", "message",
                        "«%s» no se ve en la tienda. Publícalo o quítalo del combo.".formatted(product.name())));
            }
        }
        if (images.isEmpty()) {
            missing.add(Map.of("field", "images", "message", "Sube al menos una foto."));
        }
        if (!missing.isEmpty()) {
            throw new ApiException(status, code, detail, missing);
        }
    }

    private static void requireValidPrice(Bundle bundle, Map<UUID, ProductState> states) {
        BigDecimal price = price(bundle, states);
        if (price != null && price.compareTo(BundleDirectory.MAX_PRICE) > 0) {
            throw ApiException.invalidField("items", "El combo costaría más de Bs 9999999,99.");
        }
    }

    private void requireFree(String slug, String sku, UUID id) {
        if (bundles.existsBySku(sku, id)) {
            throw ApiException.invalidField("sku", "Otro combo ya usa ese código.");
        }
        boolean redirected = redirects.resolve(BundleDirectory.REDIRECT_TYPE, slug)
                .filter(owner -> !owner.equals(id)).isPresent();
        if (redirected || bundles.existsBySlug(slug, id)) {
            throw ApiException.invalidField("slug", "Esa dirección ya se usa o se usó en otro combo.");
        }
    }

    private static String normalizedSku(String sku) {
        String code = sku.strip().toUpperCase(Locale.ROOT);
        if (!SKU.matcher(code).matches()) {
            throw ApiException.invalidField("sku", "Usa hasta 40 letras sin tilde, números, puntos, guiones o barras.");
        }
        return code;
    }

    private Detail changeStatus(Bundle bundle, PublicationStatus status, String action) {
        PublicationStatus previous = bundle.status();
        bundle.changeStatus(status);
        return saved(bundle, action, Map.of("status", Map.of("before", previous.name(), "after", status.name())));
    }

    private Detail saved(Bundle bundle, String action, Map<String, ?> changes) {
        bundles.flush();
        audit.record(action, "bundle", bundle.id(), changes);
        return view(bundle);
    }

    private Detail view(Bundle b) {
        Map<UUID, ProductState> states = products.states(ids(b.items()));
        Map<UUID, MediaAsset> images = media.find(b.images().stream().map(BundleImage::imageId).toList());
        return new Detail(b.id(), b.name(), b.slug(), b.sku(), b.description(), b.status(),
                b.firstPublishedAt() != null, b.pricingMode(), text(b.fixedPrice()), text(sum(b, states)),
                text(price(b, states)), availability(b, states), visible(b, states),
                b.items().stream().map(i -> Item.of(states.get(i.productId()), i.quantity())).toList(),
                b.images().stream().map(i -> new Image(images.get(i.imageId()), i.alt())).toList(), b.version());
    }

    private static BigDecimal price(Bundle bundle, Map<UUID, ProductState> states) {
        return bundle.priceFrom(sum(bundle, states));
    }

    /** {@code null} sin productos o si alguno no tiene precio. */
    private static BigDecimal sum(Bundle bundle, Map<UUID, ProductState> states) {
        BigDecimal sum = BigDecimal.ZERO;
        for (BundleItem item : bundle.items()) {
            BigDecimal price = states.get(item.productId()).price();
            if (price == null) {
                return null;
            }
            sum = sum.add(price.multiply(BigDecimal.valueOf(item.quantity())));
        }
        return sum.signum() == 0 ? null : sum;
    }

    private static Availability availability(Bundle bundle, Map<UUID, ProductState> states) {
        return BundleDirectory.availability(
                bundle.items().stream().map(i -> states.get(i.productId()).availability()).toList());
    }

    private static boolean visible(Bundle bundle, Map<UUID, ProductState> states) {
        return bundle.status() == PublicationStatus.PUBLISHED && !bundle.items().isEmpty()
                && bundle.items().stream().allMatch(i -> states.get(i.productId()).visible());
    }

    private static List<UUID> ids(List<BundleItem> items) {
        return items.stream().map(BundleItem::productId).toList();
    }

    /** «2 × SKU, 1 × SKU», para la auditoría. */
    private static String describe(List<BundleItem> items, Map<UUID, ProductState> states) {
        return String.join(", ", items.stream()
                .map(i -> i.quantity() + " × " + states.get(i.productId()).sku()).toList());
    }

    private Bundle find(UUID id, int version) {
        Bundle bundle = find(id);
        if (bundle.version() != version) {
            throw ApiException.staleVersion();
        }
        return bundle;
    }

    private Bundle find(UUID id) {
        return bundles.findById(id).orElseThrow(ApiException::notFound);
    }

    private static void requireStatus(Bundle bundle, Set<PublicationStatus> expected, String message) {
        if (!expected.contains(bundle.status())) {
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
