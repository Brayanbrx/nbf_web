package bo.saludplena.catalog;

import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiClient.Result;
import bo.saludplena.support.ApiIntegrationTest;
import bo.saludplena.support.TestImages;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;

/** Datos de prueba del catálogo, creados por la API igual que desde el panel. */
public abstract class ProductApiTest extends ApiIntegrationTest {

    protected static final String PRODUCTS = "/api/v1/admin/products";
    protected static final String PUBLIC = "/api/v1/public/products";
    private static final byte[] PHOTO = TestImages.png(600, 600);
    private static final byte[] OTHER_PHOTO = TestImages.png(620, 600);
    private static final byte[] LOGO = TestImages.png(200, 80);

    protected ApiClient panel;

    public record Brand(String id, String slug, String name) {
    }

    public record Item(String id, String slug, String sku, String name) {

        public String path(String suffix) {
            return PRODUCTS + "/" + id + suffix;
        }
    }

    @BeforeEach
    protected void logIn() {
        panel = loggedInAdmin(createAdmin());
    }

    protected static String unique() {
        return UUID.randomUUID().toString().substring(0, 13);
    }

    protected Brand brand(String currency, String rate) {
        String slug = "m-" + unique();
        Map<String, Object> body = new HashMap<>(Map.of("name", "Firma " + slug, "slug", slug,
                "priceCurrency", currency));
        if (rate != null) {
            body.put("exchangeRate", rate);
        }
        return new Brand(panel.post("/api/v1/admin/brands", body).expect(201).json("$.id"), slug, "Firma " + slug);
    }

    protected Brand publishedBrand() {
        Brand brand = brand("BOB", null);
        publish(brand);
        return brand;
    }

    protected void publish(Brand brand) {
        String logo = panel.upload("LOGO", "logo.png", LOGO).expect(201).json("$.id");
        panel.put("/api/v1/admin/brands/" + brand.id(), Map.of("name", brand.name(), "slug", brand.slug(),
                "description", "Texto", "logoId", logo, "version", brandVersion(brand))).expect(200);
        brandAction(brand, "publish").expect(200);
    }

    protected Result brandAction(Brand brand, String action) {
        return panel.post("/api/v1/admin/brands/" + brand.id() + "/" + action,
                Map.of("version", brandVersion(brand)));
    }

    protected int brandVersion(Brand brand) {
        return version("brands", UUID.fromString(brand.id()));
    }

    protected String category(String name, String parentId) {
        Map<String, Object> body = new HashMap<>(Map.of("name", name, "slug", "c-" + unique()));
        body.put("parentId", parentId);
        return panel.post("/api/v1/admin/categories", body).expect(201).json("$.id");
    }

    protected String goal() {
        String slug = "o-" + unique();
        return panel.post("/api/v1/admin/wellness-goals", Map.of("name", slug, "slug", slug, "icon", "ENERGY"))
                .expect(201).json("$.id");
    }

    protected String slugOf(String table, String id) {
        return jdbc.sql("SELECT slug FROM " + table + " WHERE id = ?").param(UUID.fromString(id))
                .query(String.class).single();
    }

    protected String photo() {
        return panel.upload("PRODUCT", "foto.png", PHOTO).expect(201).json("$.id");
    }

    protected String otherPhoto() {
        return panel.upload("PRODUCT", "otra.png", OTHER_PHOTO).expect(201).json("$.id");
    }

    protected static Map<String, Object> newProduct(Brand brand, String name, String basePrice) {
        String slug = "p-" + unique();
        Map<String, Object> body = new HashMap<>(Map.of("brandId", brand.id(), "name", name, "slug", slug,
                "sku", slug.toUpperCase()));
        if (basePrice != null) {
            body.put("basePrice", basePrice);
        }
        return body;
    }

    protected Item create(Brand brand, String name, String basePrice) {
        Map<String, Object> body = newProduct(brand, name, basePrice);
        return new Item(panel.post(PRODUCTS, body).expect(201).json("$.id"), (String) body.get("slug"),
                (String) body.get("sku"), name);
    }

    protected int version(Item item) {
        return version("products", UUID.fromString(item.id()));
    }

    protected Map<String, Object> data(Item item, Map<String, Object> changes) {
        Map<String, Object> body = new HashMap<>(Map.of("name", item.name(), "slug", item.slug(), "sku", item.sku(),
                "presentation", "CAPSULES", "availability", "AVAILABLE", "goalIds", List.of(), "images", List.of(),
                "version", version(item)));
        body.putAll(changes);
        return body;
    }

    protected Result edit(Item item, Map<String, Object> changes) {
        return panel.put(item.path(""), data(item, changes));
    }

    protected Result act(Item item, String action) {
        return panel.post(item.path("/" + action), Map.of("version", version(item)));
    }

    /** Producto publicado; {@code changes} completa o cambia sus datos. */
    protected Item published(Brand brand, String name, String price, String categoryId, Map<String, Object> changes) {
        Item item = create(brand, name, price);
        Map<String, Object> all = new HashMap<>(Map.of("categoryId", categoryId,
                "images", List.of(Map.of("imageId", photo()))));
        all.putAll(changes);
        edit(item, all).expect(200);
        act(item, "publish").expect(200);
        return item;
    }

    protected static final String BUNDLES = "/api/v1/admin/bundles";

    public record Bundle(String id, String slug, String sku, String name) {
    }

    protected Bundle createBundle(String name) {
        String slug = "k-" + unique();
        Map<String, Object> body = Map.of("name", name, "slug", slug, "sku", slug);
        return new Bundle(panel.post(BUNDLES, body).expect(201).json("$.id"), slug, slug.toUpperCase(), name);
    }

    protected static Map<String, Object> part(Item item, int quantity) {
        return Map.of("productId", item.id(), "quantity", quantity);
    }

    protected int version(Bundle bundle) {
        return version("bundles", UUID.fromString(bundle.id()));
    }

    protected Result editBundle(Bundle bundle, Map<String, Object> changes) {
        Map<String, Object> body = new HashMap<>(Map.of("name", bundle.name(), "slug", bundle.slug(), "sku",
                bundle.sku(), "items", List.of(), "images", List.of(Map.of("imageId", photo())),
                "version", version(bundle)));
        body.putAll(changes);
        return panel.put(BUNDLES + "/" + bundle.id(), body);
    }

    protected Result act(Bundle bundle, String action) {
        return panel.post(BUNDLES + "/" + bundle.id() + "/" + action, Map.of("version", version(bundle)));
    }

    protected Result fixPrice(Bundle bundle, String price) {
        Map<String, Object> body = new HashMap<>(Map.of("pricingMode",
                price == null ? "SUM_OF_ITEMS" : "FIXED_PRICE", "version", version(bundle)));
        body.put("fixedPrice", price);
        return panel.patch(BUNDLES + "/" + bundle.id() + "/price", body);
    }

    /** @param price {@code null} para cobrar la suma */
    protected Bundle publishedBundle(String name, String price, Object... parts) {
        Bundle bundle = createBundle(name);
        editBundle(bundle, Map.of("items", List.of(parts))).expect(200);
        fixPrice(bundle, price).expect(200);
        act(bundle, "publish").expect(200);
        return bundle;
    }
}
