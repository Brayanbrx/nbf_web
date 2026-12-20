package bo.saludplena.catalog;

import bo.saludplena.brands.BrandDirectory;
import bo.saludplena.brands.BrandDirectory.BrandInfo;
import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.shared.web.ApiException;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Guarda lo que llega de una importación con los mismos servicios, permisos y auditoría que el panel.
 * Nunca publica, archiva ni borra un producto.
 */
@Service
public class CatalogImport {

    /**
     * Un dato {@code null} conserva el actual.
     *
     * @param productId {@code null} para crear el producto
     * @param version   la que se vio en la vista previa
     * @param basePrice {@code null} conserva el actual
     * @param price     precio en bolivianos que se mostró; si hoy sería otro, no se guarda
     */
    public record Row(UUID productId, Integer version, String brand, String sku, String name, String category,
            BigDecimal basePrice, BigDecimal price, Availability availability, Presentation presentation,
            String netContent, List<String> goals, String description, String ingredients, String directions,
            String warnings, String allergens, Boolean featured) {
    }

    /** Producto al que puede corresponder una foto. */
    public record PhotoTarget(UUID id, String name, int photos) {
    }

    public static final int MAX_PHOTOS = 10;
    private static final int MAX_FEATURED = 12;
    private static final int MAX_SLUG = 80;

    private final ProductService service;
    private final ProductRepository products;
    private final CategoryRepository categories;
    private final WellnessGoalRepository goals;
    private final BrandDirectory brands;
    private final JdbcClient jdbc;

    CatalogImport(ProductService service, ProductRepository products, CategoryRepository categories,
            WellnessGoalRepository goals, BrandDirectory brands, JdbcClient jdbc) {
        this.service = service;
        this.products = products;
        this.categories = categories;
        this.goals = goals;
        this.brands = brands;
        this.jdbc = jdbc;
    }

    /** Permisos que exige una fila. La vista previa los comprueba, y al guardar se comprueban otra vez. */
    public static List<String> missingPermissions(boolean create, boolean content, boolean price, boolean featured) {
        Set<String> own = CurrentPrincipal.permissions();
        List<String> missing = new ArrayList<>();
        if (create && !own.contains("products.create")) {
            missing.add("No tienes permiso para crear productos.");
        }
        if ((create || content) && !own.contains("products.update")) {
            missing.add("No tienes permiso para editar productos.");
        }
        if (price && !own.contains("products.price.update")) {
            missing.add("No tienes permiso para cambiar precios.");
        }
        if (featured && !own.contains("brands.update")) {
            missing.add("No tienes permiso para elegir los productos estrella.");
        }
        return missing;
    }

    @Transactional
    public void apply(Row row) {
        BrandInfo brand = brands.all().stream().filter(b -> b.name().equalsIgnoreCase(row.brand())).findFirst()
                .orElseThrow(() -> rejected("La marca ya no existe con ese nombre."));
        boolean create = row.productId() == null;
        if (create) {
            require(missingPermissions(true, true, row.basePrice() != null, Boolean.TRUE.equals(row.featured())));
        }
        Product product = create ? create(brand, row) : current(row);
        ProductContent content = merge(product, row);
        boolean edited = !same(product, content);
        boolean repriced = !create && row.basePrice() != null
                && (product.basePrice() == null || product.basePrice().compareTo(row.basePrice()) != 0);
        boolean star = row.featured() != null && row.featured() != isFeatured(product.id());
        require(missingPermissions(false, edited, repriced, star));
        if (edited) {
            service.update(product.id(), content, product.version());
        }
        if (repriced) {
            service.changePrice(product.id(), row.basePrice(), product.version());
        }
        if ((create || repriced) && row.basePrice() != null && product.price().compareTo(row.price()) != 0) {
            throw rejected("El tipo de cambio de la marca cambió. Sube el archivo otra vez para ver el precio nuevo.");
        }
        if (star) {
            star(brand.id(), product.id(), row.featured());
        }
    }

    private static void require(List<String> missing) {
        if (!missing.isEmpty()) {
            throw ApiException.forbidden("FORBIDDEN", String.join(" ", missing));
        }
    }

    /** Códigos de la marca. El código se compara en mayúsculas y «/» puede venir como «_». */
    @Transactional(readOnly = true)
    public Map<String, PhotoTarget> photoTargets(UUID brandId) {
        Map<String, PhotoTarget> targets = new HashMap<>();
        jdbc.sql("""
                SELECT p.id, p.sku, p.name, (SELECT count(*) FROM product_images i WHERE i.product_id = p.id) AS photos
                FROM products p WHERE p.brand_id = ? AND p.publication_status <> 'ARCHIVED' ORDER BY p.sku DESC
                """).param(brandId).query(rs -> {
                    String sku = rs.getString("sku");
                    var target = new PhotoTarget(rs.getObject("id", UUID.class), rs.getString("name"),
                            rs.getInt("photos"));
                    targets.putIfAbsent(sku.replace('/', '_'), target);
                    targets.put(sku, target);
                });
        return targets;
    }

    /**
     * Pone la foto en su lugar. Si ya había una ahí, deja de usarse, pero sigue en la biblioteca; las demás
     * no se tocan.
     *
     * @param position desde 1; si faltan fotos antes, va al final
     */
    @Transactional
    public void putPhoto(UUID productId, int position, UUID imageId) {
        Product product = products.findById(productId).orElseThrow(() -> rejected("El producto ya no existe."));
        if (product.status() == PublicationStatus.ARCHIVED) {
            throw rejected("El producto está archivado.");
        }
        List<ProductImage> images = new ArrayList<>(product.images());
        ProductImage photo = new ProductImage(imageId, null);
        int index = Math.min(position - 1, images.size());
        if (images.stream().anyMatch(i -> i.imageId().equals(imageId))) {
            if (index < images.size() && images.get(index).imageId().equals(imageId)) {
                return;
            }
            throw rejected("El producto ya tiene esta misma foto en otro lugar.");
        }
        if (index < images.size()) {
            images.set(index, photo);
        } else if (images.size() < MAX_PHOTOS) {
            images.add(photo);
        } else {
            throw rejected("El producto ya tiene %d fotos.".formatted(MAX_PHOTOS));
        }
        service.update(productId, withImages(product, images), product.version());
    }

    private Product create(BrandInfo brand, Row row) {
        if (products.existsBySku(brand.id(), row.sku(), new UUID(0, 0))) {
            throw rejected("Alguien creó este código después de la vista previa. Sube el archivo otra vez.");
        }
        UUID id = service.create(brand.id(), row.name(), freeSlug(row.name(), row.sku()), row.sku(), row.basePrice()).id();
        return products.findById(id).orElseThrow();
    }

    private Product current(Row row) {
        Product product = products.findById(row.productId()).orElseThrow(() -> rejected("El producto ya no existe."));
        if (product.version() != row.version()) {
            throw rejected("Alguien cambió este producto después de la vista previa. Sube el archivo otra vez.");
        }
        return product;
    }

    private ProductContent merge(Product p, Row row) {
        return new ProductContent(or(row.name(), p.name()), p.slug(), p.sku(),
                row.category() == null ? p.categoryId() : category(row.category(), p.categoryId()),
                or(row.presentation(), p.presentation()), or(row.availability(), p.availability()),
                or(row.netContent(), p.netContent()), or(row.description(), p.description()),
                or(row.ingredients(), p.ingredients()), or(row.directions(), p.directions()),
                or(row.warnings(), p.warnings()), or(row.allergens(), p.allergens()),
                row.goals() == null ? p.goalIds() : goals(row.goals()), p.images());
    }

    private static ProductContent withImages(Product p, List<ProductImage> images) {
        return new ProductContent(p.name(), p.slug(), p.sku(), p.categoryId(), p.presentation(), p.availability(),
                p.netContent(), p.description(), p.ingredients(), p.directions(), p.warnings(), p.allergens(),
                p.goalIds(), images);
    }

    private static boolean same(Product p, ProductContent content) {
        return withImages(p, p.images()).equals(content);
    }

    private static <T> T or(T value, T current) {
        return value == null ? current : value;
    }

    /** La categoría actual se acepta aunque esté desactivada: así se puede reimportar una exportación. */
    private UUID category(String path, UUID current) {
        Map<String, Category> paths = paths(categories.findAllSorted());
        Category found = paths.get(path.toLowerCase(Locale.ROOT));
        if (found == null || !found.active() && !found.id().equals(current)) {
            throw rejected("La ruta de categoría no existe o está inactiva.");
        }
        return found.id();
    }

    /** Rutas completas en minúsculas, «raíz > hija». */
    static Map<String, Category> paths(List<Category> all) {
        Map<UUID, Category> tree = all.stream().collect(Collectors.toMap(Category::id, Function.identity()));
        Map<String, Category> paths = new HashMap<>();
        for (Category category : all) {
            String path = category.name();
            for (Category parent = tree.get(category.parentId()); parent != null; parent = tree.get(parent.parentId())) {
                path = parent.name() + " > " + path;
            }
            paths.put(path.toLowerCase(Locale.ROOT), category);
        }
        return paths;
    }

    private Set<UUID> goals(List<String> names) {
        Map<String, UUID> known = goals.findAllSorted().stream()
                .collect(Collectors.toMap(g -> g.name().toLowerCase(Locale.ROOT), WellnessGoal::id));
        Set<UUID> ids = new HashSet<>();
        for (String name : names) {
            UUID id = known.get(name.toLowerCase(Locale.ROOT));
            if (id == null) {
                throw rejected("El objetivo «%s» no existe.".formatted(name));
            }
            ids.add(id);
        }
        return ids;
    }

    private boolean isFeatured(UUID productId) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM brand_featured_products WHERE product_id = ?)").param(productId)
                .query(Boolean.class).single();
    }

    private void star(UUID brandId, UUID productId, boolean featured) {
        // El mismo bloqueo que usa el panel: dos cambios a la vez se aplican uno detrás de otro.
        brands.lockExchangeRate(brandId);
        List<UUID> chosen = new ArrayList<>(jdbc.sql(
                "SELECT product_id FROM brand_featured_products WHERE brand_id = ? ORDER BY sort_order")
                .param(brandId).query(UUID.class).list());
        chosen.remove(productId);
        if (featured) {
            if (chosen.size() >= MAX_FEATURED) {
                throw rejected("La marca ya tiene %d productos estrella.".formatted(MAX_FEATURED));
            }
            chosen.add(productId);
        }
        products.flush();
        service.updateFeatured(brandId, chosen);
    }

    /** Del nombre; si ya se usa o se usó, con el código detrás. */
    private String freeSlug(String name, String sku) {
        String base = slug(name);
        String code = slug(sku);
        for (String option : List.of(base, join(base, code), join("producto", UUID.randomUUID().toString()))) {
            if (option.length() >= 2 && !products.existsBySlug(option, new UUID(0, 0)) && !wasUsed(option)) {
                return option;
            }
        }
        throw new IllegalStateException("Sin dirección libre");
    }

    private boolean wasUsed(String slug) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM slug_redirects WHERE entity_type = ? AND old_slug = ?)")
                .params(ProductService.REDIRECT_TYPE, slug).query(Boolean.class).single();
    }

    private static String join(String base, String suffix) {
        int room = MAX_SLUG - suffix.length() - 1;
        return slug((base.length() > room ? base.substring(0, room) : base) + "-" + suffix);
    }

    private static String slug(String text) {
        String plain = Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
        return plain.length() > MAX_SLUG ? plain.substring(0, MAX_SLUG).replaceAll("-$", "") : plain;
    }

    private static ApiException rejected(String message) {
        return ApiException.conflict("ROW_REJECTED", message);
    }
}
