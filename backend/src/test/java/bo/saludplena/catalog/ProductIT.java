package bo.saludplena.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiClient.Result;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;

/** F4.01 y F4.02: identidad, precio, publicación, fotos y recálculo por tipo de cambio. */
class ProductIT extends ProductApiTest {

    private static void assertField(Result result, String field) {
        result.expect(400, "VALIDATION_ERROR");
        assertThat(result.<List<String>>json("$.fieldErrors[*].field")).containsExactly(field);
    }

    @Test
    void newProductsAreDraftsPricedInBolivianosByTheServer() {
        Item item = create(brand("USD", "9.80"), "Producto", "12.35");
        Result detail = panel.get(item.path("")).expect(200);
        assertThat(detail.<String>json("$.basePrice")).isEqualTo("12.35");
        assertThat(detail.<String>json("$.price")).isEqualTo("121.03");
        assertThat(detail.<String>json("$.status")).isEqualTo("DRAFT");
        assertThat(detail.<String>json("$.availability")).isEqualTo("ON_REQUEST");
        browser().get(PUBLIC + "/" + item.slug()).expect(404);
    }

    @Test
    void invalidPricesAreRejected() {
        Brand brand = brand("USD", "9.80");
        for (String price : List.of("0", "-1", "0.00", "1.234", "12345678", "1e999999999")) {
            assertField(panel.post(PRODUCTS, newProduct(brand, "X", price)), "basePrice");
        }
        Item item = create(brand, "Producto", null);
        String path = item.path("/price");
        assertField(panel.patch(path, Map.of("basePrice", "0", "version", 0)), "basePrice");
        panel.patch(path, Map.of("basePrice", "abc", "version", 0)).expect(400);
        panel.patch(path, Map.of("version", 0)).expect(400, "VALIDATION_ERROR");
        // Cabe en dólares, pero no en bolivianos.
        assertField(panel.patch(path, Map.of("basePrice", "9999999.99", "version", 0)), "basePrice");
        // El navegador no puede fijar el precio en bolivianos.
        assertField(panel.patch(path, Map.of("basePrice", "10", "price", "1", "version", 0)), "price");
        assertField(edit(item, Map.of("price", "1")), "price");
        assertThat(panel.get(item.path("")).<String>json("$.price")).isNull();
    }

    @Test
    void settingPricesNeedsItsOwnPermission() {
        Brand brand = brand("BOB", null);
        Item item = create(brand, "Producto", "10");
        ApiClient editor = loggedInAdmin(createUserWith("products.read", "products.create", "products.update"));
        editor.post(PRODUCTS, newProduct(brand, "Con precio", "10")).expect(403, "FORBIDDEN");
        editor.post(PRODUCTS, newProduct(brand, "Sin precio", null)).expect(201);
        editor.patch(item.path("/price"), Map.of("basePrice", "1", "version", 0)).expect(403);
        editor.post(item.path("/publish"), Map.of("version", 0)).expect(403);
        editor.post(item.path("/archive"), Map.of("version", 0)).expect(403);
        // Los formularios funcionan sin los permisos de marcas, categorías y objetivos.
        assertThat(editor.get(PRODUCTS + "/options").expect(200).<List<String>>json("$.brands[*].id"))
                .contains(brand.id());
    }

    @Test
    void codesAreUniquePerBrandAndAddressesInTheWholeStore() {
        Brand brand = brand("BOB", null);
        Brand other = brand("BOB", null);
        Item item = create(brand, "Producto", null);

        Map<String, Object> sameSku = newProduct(brand, "Otro", null);
        sameSku.put("sku", " " + item.sku().toLowerCase() + " ");
        assertField(panel.post(PRODUCTS, sameSku), "sku");
        sameSku.put("brandId", other.id());
        assertThat(panel.post(PRODUCTS, sameSku).expect(201).<String>json("$.sku")).isEqualTo(item.sku());

        Map<String, Object> sameSlug = newProduct(other, "Otro", null);
        sameSlug.put("slug", item.slug());
        assertField(panel.post(PRODUCTS, sameSlug), "slug");
        for (String sku : List.of("Ñ-1", "A B", "-A", "<b>", "A".repeat(41))) {
            Map<String, Object> body = newProduct(brand, "X", null);
            body.put("sku", sku);
            assertField(panel.post(PRODUCTS, body), "sku");
        }
    }

    @Test
    void twoIdenticalProductsAtOnceLeaveOnlyOne() throws Exception {
        Map<String, Object> body = newProduct(brand("BOB", null), "Producto", "10");
        ApiClient other = loggedInAdmin(createAdmin());
        List<Integer> statuses = atOnce(() -> panel.post(PRODUCTS, body), () -> other.post(PRODUCTS, body));
        assertThat(statuses).contains(201);
        assertThat(statuses).containsAnyOf(400, 409);
    }

    @Test
    void publishingNeedsCategoryPriceAndPhoto() {
        Brand brand = brand("BOB", null);
        Item item = create(brand, "Producto", null);
        Result incomplete = act(item, "publish").expect(409, "NOT_READY_TO_PUBLISH");
        assertThat(incomplete.<List<String>>json("$.fieldErrors[*].field"))
                .containsExactlyInAnyOrder("categoryId", "basePrice", "images");

        edit(item, Map.of("categoryId", category("Cat " + unique(), null),
                "images", List.of(Map.of("imageId", photo())))).expect(200);
        panel.patch(item.path("/price"), Map.of("basePrice", "10", "version", version(item))).expect(200);
        act(item, "publish").expect(200);
        act(item, "publish").expect(409, "INVALID_STATUS");

        // Con la marca en borrador, nadie lo ve todavía.
        browser().get(PUBLIC + "/" + item.slug()).expect(404);
        publish(brand);
        browser().get(PUBLIC + "/" + item.slug()).expect(200);

        // Publicado, no puede quedarse sin lo necesario.
        assertField(edit(item, Map.of("images", List.of(Map.of("imageId", photo())))), "categoryId");
        assertField(edit(item, Map.of("categoryId", category("Cat " + unique(), null))), "images");
    }

    private Result page(Item item, String summary, List<Map<String, Object>> sections) {
        return panel.put(item.path("/page"), Map.of("summary", summary, "sections", sections, "version", version(item)));
    }

    @Test
    void thePageKeepsItsSectionsInOrderWithTheQuestionsLast() {
        Item item = published(publishedBrand(), "Producto", "10", category("Cat " + unique(), null), Map.of());
        Object qa = List.of(Map.of("question", " ¿Uno? ", "answer", "Dos"));
        Map<String, Object> faq = Map.of("type", "FAQ", "enabled", true, "items", qa, "body", "No se usa");
        String image = photo();
        Map<String, Object> story = Map.of("type", "STORY", "enabled", true, "title", "<b>Origen</b>", "body", "Texto",
                "desktopImageId", image, "imageAlt", "Una foto", "imageRight", true, "background", "SOFT");
        Map<String, Object> video = Map.of("type", "VIDEO", "enabled", true, "title", "Míralo", "videoUrl",
                "https://youtu.be/aB3_-xYz901?si=rastreo");
        Map<String, Object> hidden = Map.of("type", "STATS", "enabled", false, "title", "Cifras", "items", qa);

        Result saved = page(item, " Una frase ", List.of(faq, story, hidden, video)).expect(200);
        assertThat(saved.<List<String>>json("$.sections[*].type")).containsExactly("STORY", "STATS", "VIDEO", "FAQ");
        assertThat(saved.<String>json("$.sections[0].desktopImage.id")).isEqualTo(image);

        Result shown = browser().get(PUBLIC + "/" + item.slug()).expect(200);
        assertThat(shown.<String>json("$.summary")).isEqualTo("Una frase");
        assertThat(shown.<List<String>>json("$.sections[*].type")).containsExactly("STORY", "VIDEO", "FAQ");
        assertThat(shown.<Boolean>json("$.sections[0].imageRight")).isTrue();
        assertThat(shown.<String>json("$.sections[0].background")).isEqualTo("SOFT");
        assertThat(shown.<List<Object>>json("$.sections[0].desktopImage.sources")).isNotEmpty();
        assertThat(shown.<String>json("$.sections[1].videoUrl")).isEqualTo("https://www.youtube.com/watch?v=aB3_-xYz901");
        assertThat(shown.<String>json("$.sections[2].items[0].question")).isEqualTo("¿Uno?");
        assertThat(shown.<String>json("$.sections[2].body")).isNull();

        // Editar los datos no toca la página, y una foto en uso no se puede borrar.
        edit(item, Map.of("description", "Otra", "categoryId", category("Cat " + unique(), null),
                "images", List.of(Map.of("imageId", photo())))).expect(200);
        assertThat(panel.get(item.path("")).<List<Object>>json("$.sections")).hasSize(4);
        panel.delete("/api/v1/admin/media/" + image).expect(409);

        page(item, "", List.of()).expect(200);
        assertThat(browser().get(PUBLIC + "/" + item.slug()).<List<Object>>json("$.sections")).isEmpty();
    }

    @Test
    void thePageRejectsIncompleteSections() {
        Item item = create(brand("BOB", null), "Producto", null);
        Object qa = List.of(Map.of("question", "a", "answer", "b"));
        Map<String, Object> faq = Map.of("type", "FAQ", "enabled", true, "items", qa);
        assertField(page(item, "", List.of(faq, faq)), "sections[1].type");
        assertField(page(item, "", List.of(Map.of("type", "FAQ", "enabled", true))), "sections[0].items");
        assertField(page(item, "", List.of(Map.of("type", "STEPS", "enabled", true, "items", qa))), "sections[0].title");
        assertField(page(item, "", List.of(Map.of("type", "STORY", "enabled", true, "title", "t"))), "sections[0].body");
        assertField(page(item, "", List.of(Map.of("type", "STORY", "enabled", true, "title", "t", "body", "b",
                "desktopImageId", photo()))), "sections[0].imageAlt");
        assertField(page(item, "", List.of(Map.of("type", "STORY", "enabled", true, "title", "t", "body", "b",
                "desktopImageId", UUID.randomUUID()))), "sections[0].desktopImageId");
        assertField(page(item, "", List.of(Map.of("type", "VIDEO", "enabled", true, "title", "t", "videoUrl",
                "https://www.youtube.com/@canal"))), "sections[0].videoUrl");
        assertField(page(item, "x".repeat(201), List.of()), "summary");
        ApiClient reader = loggedInAdmin(createUserWith("products.read"));
        reader.put(item.path("/page"), Map.of("sections", List.of(), "version", 0)).expect(403);
        panel.put(item.path("/page"), Map.of("sections", List.of(), "version", 99)).expect(409);
    }

    @Test
    void archivedProductsDisappearFromTheStoreButKeepTheirData() {
        Brand brand = publishedBrand();
        Item item = published(brand, "Producto", "10", category("Cat " + unique(), null),
                Map.of("description", "Texto que se conserva"));
        act(item, "archive").expect(200);
        browser().get(PUBLIC + "/" + item.slug()).expect(404);
        assertThat(panel.get(item.path("")).expect(200).<String>json("$.description"))
                .isEqualTo("Texto que se conserva");
        panel.delete(item.path("")).expect(405);
        act(item, "publish").expect(409, "INVALID_STATUS");
        assertThat(act(item, "restore").expect(200).<String>json("$.status")).isEqualTo("DRAFT");
        act(item, "publish").expect(200);
        act(item, "unpublish").expect(200);
        browser().get(PUBLIC + "/" + item.slug()).expect(404);
    }

    @Test
    void oldAddressesLeadToTheProductAndAreNotReused() {
        Brand brand = publishedBrand();
        String category = category("Cat " + unique(), null);
        Item item = published(brand, "Producto", "10", category, Map.of());
        Map<String, Object> rest = Map.of("categoryId", category, "images", List.of(Map.of("imageId", photo())));
        Map<String, Object> renamed = new java.util.HashMap<>(rest);
        renamed.put("slug", item.slug() + "-nuevo");
        edit(item, renamed).expect(200);

        assertThat(browser().get(PUBLIC + "/" + item.slug()).expect(200).<String>json("$.slug"))
                .isEqualTo(item.slug() + "-nuevo");
        Map<String, Object> reused = newProduct(brand, "Otro", null);
        reused.put("slug", item.slug());
        assertField(panel.post(PRODUCTS, reused), "slug");
        // El propio producto sí puede recuperar su dirección.
        edit(item, rest).expect(200);
        assertThat(browser().get(PUBLIC + "/" + item.slug() + "-nuevo").expect(200).<String>json("$.slug"))
                .isEqualTo(item.slug());
    }

    @Test
    void photosKeepTheirOrderAndCannotBeDeletedWhileInUse() {
        Item item = create(brand("BOB", null), "Producto", null);
        String first = photo();
        String second = otherPhoto();
        edit(item, Map.of("images", List.of(Map.of("imageId", first, "alt", "Frente"),
                Map.of("imageId", second)))).expect(200);
        Result swapped = edit(item, Map.of("images", List.of(Map.of("imageId", second),
                Map.of("imageId", first, "alt", "Frente")))).expect(200);
        assertThat(swapped.<List<String>>json("$.images[*].image.id")).containsExactly(second, first);
        assertThat(swapped.<String>json("$.images[1].alt")).isEqualTo("Frente");
        panel.delete("/api/v1/admin/media/" + second).expect(409, "MEDIA_IN_USE");

        assertField(edit(item, Map.of("images", List.of(Map.of("imageId", first), Map.of("imageId", first)))),
                "images[1].imageId");
        String logo = panel.upload("LOGO", "logo.png", bo.saludplena.support.TestImages.png(300, 100))
                .expect(201).json("$.id");
        assertField(edit(item, Map.of("images", List.of(Map.of("imageId", logo)))), "images[0].imageId");
        assertField(edit(item, Map.of("images", Collections.nCopies(11, Map.of("imageId", first)))), "images");
    }

    @Test
    void simultaneousEditionsDoNotOverwriteEachOther() {
        Item item = create(brand("BOB", null), "Producto", "10");
        Map<String, Object> stale = data(item, Map.of("description", "Segunda"));
        edit(item, Map.of("description", "Primera")).expect(200);
        panel.put(item.path(""), stale).expect(409, "STALE_VERSION");
        panel.patch(item.path("/price"), Map.of("basePrice", "5", "version", stale.get("version")))
                .expect(409, "STALE_VERSION");
        // Cambiar solo objetivos o fotos también cuenta como una edición.
        int before = version(item);
        edit(item, Map.of("description", "Primera", "goalIds", List.of(goal()))).expect(200);
        assertThat(version(item)).isGreaterThan(before);
    }

    @Test
    void changingTheExchangeRateRecalculatesTheWholeBrand() {
        Brand brand = brand("USD", "10.00");
        Brand untouched = brand("USD", "10.00");
        Item a = create(brand, "A", "12.35");
        Item archived = create(brand, "B", "1.00");
        act(archived, "archive").expect(200);
        Item noPrice = create(brand, "C", null);
        Item foreign = create(untouched, "D", "12.35");
        Map<String, Object> stale = data(a, Map.of());
        String rate = "/api/v1/admin/brands/" + brand.id() + "/exchange-rate";

        Result preview = panel.post(rate + "/preview", Map.of("exchangeRate", "9.80")).expect(200);
        assertThat(preview.<List<String>>json("$.products[*].currentPrice")).containsExactly("123.50", "10.00");
        assertThat(preview.<List<String>>json("$.products[*].newPrice")).containsExactly("121.03", "9.80");
        assertThat(price(a)).isEqualTo("123.50");

        panel.put(rate, Map.of("exchangeRate", "9.80", "confirmLargeChange", false, "version",
                brandVersion(brand))).expect(200);
        assertThat(List.of(price(a), price(archived), price(foreign))).containsExactly("121.03", "9.80", "123.50");
        assertThat(price(noPrice)).isNull();
        assertThat(panel.get(rate + "/history").<Integer>json("$[0].productsAffected")).isEqualTo(2);
        panel.put(a.path(""), stale).expect(409, "STALE_VERSION");

        // Un tipo de cambio que dejaría un precio en cero no se puede ni previsualizar.
        Item cheap = create(brand, "Barato", "0.01");
        assertField(panel.post(rate + "/preview", Map.of("exchangeRate", "0.1")), "exchangeRate");
        assertField(panel.put(rate, Map.of("exchangeRate", "0.1", "confirmLargeChange", true, "version",
                brandVersion(brand))), "exchangeRate");
        assertThat(price(cheap)).isEqualTo("0.10");
    }

    /** Precio y tipo de cambio a la vez: gane quien gane, el precio en bolivianos corresponde a ambos. */
    @Test
    void pricesNeverKeepAnOldExchangeRate() throws Exception {
        Brand brand = brand("USD", "10.00");
        Item item = create(brand, "Producto", "10.00");
        ApiClient other = loggedInAdmin(createAdmin());
        for (int round = 0; round < 8; round++) {
            Map<String, Object> price = Map.of("basePrice", "1" + round + ".35", "version", version(item));
            Map<String, Object> rate = Map.of("exchangeRate", "9.8" + (round + 1), "confirmLargeChange", false,
                    "version", brandVersion(brand));
            List<Integer> statuses = atOnce(() -> panel.patch(item.path("/price"), price),
                    () -> other.put("/api/v1/admin/brands/" + brand.id() + "/exchange-rate", rate));
            assertThat(statuses.get(0)).isIn(200, 409);
            assertThat(statuses.get(1)).isEqualTo(200);
            assertThat(jdbc.sql("""
                    SELECT p.price = round(p.base_price * b.exchange_rate, 2)
                    FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.id = ?
                    """).param(UUID.fromString(item.id())).query(Boolean.class).single()).isTrue();
        }
    }

    @Test
    void categoriesWithProductsCannotBeDisabled() {
        String category = category("Cat " + unique(), null);
        Item item = create(brand("BOB", null), "Producto", null);
        edit(item, Map.of("categoryId", category)).expect(200);
        Map<String, Object> disable = Map.of("name", "Cat " + unique(), "slug", slugOf("categories", category),
                "active", false, "version", 0);
        panel.put("/api/v1/admin/categories/" + category, disable).expect(409, "CATEGORY_HAS_PRODUCTS");
        act(item, "archive").expect(200);
        panel.put("/api/v1/admin/categories/" + category, disable).expect(200);
        Item another = create(brand("BOB", null), "Otro", null);
        assertField(edit(another, Map.of("categoryId", category)), "categoryId");
    }

    @Test
    void aLandingSpotlightOnlyAcceptsProductsOfItsBrand() {
        Brand brand = publishedBrand();
        Item own = create(brand, "Propio", "10.00");
        Item foreign = create(brand("BOB", null), "Ajeno", "10.00");
        String path = "/api/v1/admin/brands/" + brand.id() + "/sections";
        panel.put(path, spotlight(brand, foreign)).expect(400, "VALIDATION_ERROR");
        panel.put(path, spotlight(brand, own)).expect(200);
        assertThat(browser().get("/api/v1/public/brands/" + brand.slug()).expect(200)
                .<String>json("$.sections[0].productSlug")).isEqualTo(own.slug());
        act(own, "archive").expect(200);
        panel.put(path, spotlight(brand, own)).expect(400, "VALIDATION_ERROR");
    }

    private Map<String, Object> spotlight(Brand brand, Item item) {
        return Map.of("version", brandVersion(brand), "sections",
                List.of(Map.of("type", "SPOTLIGHT", "enabled", true, "productSlug", item.slug())));
    }

    @Test
    void featuredProductsBelongToTheBrandAndOnlyPublishedOnesAreShown() {
        Brand brand = publishedBrand();
        String category = category("Cat " + unique(), null);
        Item first = published(brand, "Primero", "10", category, Map.of());
        Item second = published(brand, "Segundo", "10", category, Map.of());
        Item draft = create(brand, "Borrador", "10");
        Item foreign = create(brand("BOB", null), "Ajeno", "10");
        String path = "/api/v1/admin/brands/" + brand.id() + "/featured-products";

        panel.put(path, Map.of("productIds", List.of(second.id(), draft.id(), first.id()))).expect(200);
        assertThat(panel.get(path).<List<String>>json("$[*].id"))
                .containsExactly(second.id(), draft.id(), first.id());
        assertThat(browser().get("/api/v1/public/brands/" + brand.slug() + "/featured-products").expect(200)
                .<List<String>>json("$[*].slug")).containsExactly(second.slug(), first.slug());

        // La portada reúne los de todas las marcas publicadas y conserva el orden de cada una.
        assertThat(browser().get("/api/v1/public/featured-products").expect(200)
                .<List<String>>json("$[?(@.brand.slug == '" + brand.slug() + "')].slug"))
                .containsExactly(second.slug(), first.slug());

        assertField(panel.put(path, Map.of("productIds", List.of(foreign.id()))), "productIds");
        assertField(panel.put(path, Map.of("productIds", List.of(first.id(), first.id()))), "productIds");
        panel.put(path, Map.of("productIds", List.of())).expect(200);
        brandAction(brand, "unpublish").expect(200);
        browser().get("/api/v1/public/brands/" + brand.slug() + "/featured-products").expect(404);
        assertThat(browser().get("/api/v1/public/featured-products").expect(200).body()).doesNotContain(brand.slug());
    }

    @Test
    void sensitiveChangesAreAudited() {
        Item item = create(brand("USD", "10"), "Producto", "10.00");
        panel.patch(item.path("/price"), Map.of("basePrice", "12.00", "version", 0)).expect(200);
        act(item, "archive").expect(200);
        assertThat(jdbc.sql("SELECT action FROM audit_logs WHERE resource_id = ? ORDER BY id").param(item.id())
                .query(String.class).list())
                .containsExactly("product.created", "product.price_changed", "product.archived");
    }

    @Test
    void thePanelFindsProductsByAnyOfTheirData() {
        Brand brand = brand("BOB", null);
        Item item = create(brand, "Colágeno " + unique(), null);
        String query = PRODUCTS + "?brandId=" + brand.id();
        assertThat(panel.get(query + "&q=COLAGENO").expect(200).<Integer>json("$.total")).isEqualTo(1);
        assertThat(panel.get(query + "&q=" + item.sku()).<List<String>>json("$.items[*].id"))
                .containsExactly(item.id());
        assertThat(panel.get(query + "&status=PUBLISHED").<Integer>json("$.total")).isZero();
        assertThat(panel.get(query + "&status=DRAFT&availability=ON_REQUEST").<Integer>json("$.total")).isEqualTo(1);
    }

    private String price(Item item) {
        return panel.get(item.path("")).expect(200).json("$.price");
    }

    private static List<Integer> atOnce(Callable<Result> a, Callable<Result> b) throws Exception {
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            List<Integer> statuses = new ArrayList<>();
            for (Future<Result> result : pool.invokeAll(List.of(a, b))) {
                statuses.add(result.get().response().getStatus());
            }
            return statuses;
        }
    }
}
