package bo.saludplena.bundles;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.catalog.ProductApiTest;
import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiClient.Result;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** F12: gestión de combos en el panel y lo que ve la tienda. */
class BundleIT extends ProductApiTest {

    private static final String STORE = "/api/v1/public/bundles";

    private Brand nativa;
    private Brand importada;
    private String category;

    @BeforeEach
    void createBrands() {
        nativa = publishedBrand();
        importada = brand("USD", "10");
        publish(importada);
        category = category("Cat " + unique(), null);
    }

    private Item product(Brand brand, String name, String price) {
        return published(brand, name, price, category, Map.of());
    }

    private Result inStore(Bundle bundle) {
        return browser().get(STORE + "/" + bundle.slug());
    }

    @Test
    void aBundleOfTwoBrandsCostsTheSumAndFollowsTheExchangeRate() {
        Item crema = product(nativa, "Crema", "10.10");
        Item creatina = product(importada, "Creatina", "2.55");
        Bundle combo = publishedBundle("Combo energía", null, part(crema, 2), part(creatina, 1));

        Result shown = inStore(combo).expect(200);
        assertThat(shown.<String>json("$.price")).isEqualTo("45.70");
        assertThat(shown.<String>json("$.separatePrice")).isEqualTo("45.70");
        assertThat(shown.<String>json("$.availability")).isEqualTo("AVAILABLE");
        assertThat(shown.<List<String>>json("$.items[*].brand.slug"))
                .containsExactly(nativa.slug(), importada.slug());
        assertThat(shown.<List<Integer>>json("$.items[*].quantity")).containsExactly(2, 1);

        panel.put("/api/v1/admin/brands/" + importada.id() + "/exchange-rate", Map.of("exchangeRate", "11",
                "confirmLargeChange", true, "version", brandVersion(importada))).expect(200);
        assertThat(inStore(combo).<String>json("$.price")).isEqualTo("48.25");
    }

    @Test
    void aFixedPriceDoesNotFollowItsProducts() {
        Item a = product(nativa, "A", "50.00");
        Bundle combo = publishedBundle("Combo fijo", "80.00", part(a, 2));
        panel.patch(a.path("/price"), Map.of("basePrice", "70.00", "version", version(a))).expect(200);
        Result shown = inStore(combo).expect(200);
        assertThat(shown.<String>json("$.price")).isEqualTo("80.00");
        assertThat(shown.<String>json("$.separatePrice")).isEqualTo("140.00");

        fixPrice(combo, null).expect(200);
        assertThat(inStore(combo).<String>json("$.price")).isEqualTo("140.00");
        for (String bad : List.of("0", "-1", "1.234", "12345678")) {
            fixPrice(combo, bad).expect(400, "VALIDATION_ERROR");
        }
        panel.patch(BUNDLES + "/" + combo.id() + "/price",
                Map.of("pricingMode", "FIXED_PRICE", "version", version(combo))).expect(400, "VALIDATION_ERROR");
    }

    @Test
    void availabilityIsThatOfItsScarcestProduct() {
        Item a = product(nativa, "A", "10.00");
        Item b = product(nativa, "B", "10.00");
        Bundle combo = publishedBundle("Combo", null, part(a, 1), part(b, 1));
        Map<String, Object> photo = Map.of("categoryId", category, "images", List.of(Map.of("imageId", photo())));
        for (String state : List.of("ON_REQUEST", "OUT_OF_STOCK")) {
            Map<String, Object> changes = new java.util.HashMap<>(photo);
            changes.put("availability", state);
            edit(b, changes).expect(200);
            assertThat(inStore(combo).expect(200).<String>json("$.availability")).isEqualTo(state);
        }
    }

    @Test
    void aBundleDisappearsWhenOneOfItsProductsIsHidden() {
        Item a = product(nativa, "Visible", "10.00");
        Item b = product(importada, "Secreto", "10.00");
        Bundle combo = publishedBundle("Combo", null, part(a, 1), part(b, 1));
        ApiClient shop = browser();
        assertThat(shop.get(STORE).expect(200).body()).contains(combo.slug());
        assertThat(shop.get("/api/v1/public/sitemap.xml").body()).contains("/combos/" + combo.slug());
        assertThat(shop.get("/api/v1/public/settings").<Boolean>json("$.bundles")).isTrue();

        act(b, "unpublish").expect(200);
        inStore(combo).expect(404);
        assertThat(shop.get(STORE).expect(200).body()).doesNotContain(combo.slug());
        assertThat(shop.get("/api/v1/public/sitemap.xml").body()).doesNotContain(combo.slug());
        Result inPanel = panel.get(BUNDLES + "/" + combo.id()).expect(200);
        assertThat(inPanel.<String>json("$.status")).isEqualTo("PUBLISHED");
        assertThat(inPanel.<Boolean>json("$.visible")).isFalse();
        assertThat(inPanel.<List<Boolean>>json("$.items[*].visible")).containsExactly(true, false);

        act(b, "publish").expect(200);
        inStore(combo).expect(200);
        brandAction(importada, "unpublish").expect(200);
        inStore(combo).expect(404);
    }

    @Test
    void draftsNeedProductsPhotosAndVisibleProductsToBePublished() {
        Bundle combo = createBundle("Combo nuevo");
        inStore(combo).expect(404);
        Result missing = act(combo, "publish").expect(409, "NOT_READY_TO_PUBLISH");
        assertThat(missing.<List<String>>json("$.fieldErrors[*].field")).containsExactly("items", "images");

        Item draft = create(nativa, "Sin publicar", null);
        Result edited = editBundle(combo, Map.of("items", List.of(part(draft, 1)))).expect(200);
        assertThat(edited.<String>json("$.price")).isNull();
        assertThat(act(combo, "publish").expect(409, "NOT_READY_TO_PUBLISH")
                .<String>json("$.fieldErrors[0].field")).isEqualTo("items[0]");

        Item a = product(nativa, "A", "10.00");
        editBundle(combo, Map.of("items", List.of(part(a, 1)))).expect(200);
        act(combo, "publish").expect(200);
        act(combo, "publish").expect(409, "INVALID_STATUS");
        // Publicado, no puede quedar sin lo que necesita.
        editBundle(combo, Map.of()).expect(400, "VALIDATION_ERROR");
        editBundle(combo, Map.of("items", List.of(part(a, 1)), "images", List.of())).expect(400, "VALIDATION_ERROR");
        editBundle(combo, Map.of("items", List.of(part(draft, 1)))).expect(400, "VALIDATION_ERROR");

        act(combo, "archive").expect(200);
        inStore(combo).expect(404);
        act(combo, "restore").expect(200);
        assertThat(panel.get(BUNDLES + "/" + combo.id()).<String>json("$.status")).isEqualTo("DRAFT");
    }

    @Test
    void rejectsWrongContent() {
        Item a = product(nativa, "A", "10.00");
        Bundle combo = createBundle("Combo");
        editBundle(combo, Map.of("items", List.of(part(a, 1), part(a, 2)))).expect(400, "VALIDATION_ERROR");
        editBundle(combo, Map.of("items", List.of(part(a, 0)))).expect(400, "VALIDATION_ERROR");
        editBundle(combo, Map.of("items", List.of(part(a, 100)))).expect(400, "VALIDATION_ERROR");
        editBundle(combo, Map.of("items", List.of(Map.of("productId", combo.id(), "quantity", 1))))
                .expect(400, "VALIDATION_ERROR");
        Item expensive = product(nativa, "Caro", "9999999.99");
        editBundle(combo, Map.of("items", List.of(part(expensive, 2)))).expect(400, "VALIDATION_ERROR");
        editBundle(combo, Map.of("version", 99)).expect(409, "STALE_VERSION");
        Bundle other = createBundle("Otro");
        editBundle(other, Map.of("slug", combo.slug())).expect(400, "VALIDATION_ERROR");
        editBundle(other, Map.of("sku", combo.sku())).expect(400, "VALIDATION_ERROR");
    }

    @Test
    void itsProductsCanBeReorderedAndItsOldAddressStillWorks() {
        Item a = product(nativa, "A", "10.00");
        Item b = product(nativa, "B", "20.00");
        Bundle combo = publishedBundle("Combo", null, part(a, 1), part(b, 2));
        String slug = "k-" + unique();
        Result edited = editBundle(combo, Map.of("items", List.of(part(b, 2), part(a, 1)), "slug", slug)).expect(200);
        assertThat(edited.<List<String>>json("$.items[*].name")).containsExactly("B", "A");
        assertThat(inStore(combo).expect(200).<String>json("$.slug")).isEqualTo(slug);
        String logged = jdbc.sql("SELECT changes::text FROM audit_logs WHERE action = 'bundle.updated' "
                + "AND resource_id = ? ORDER BY id DESC LIMIT 1").param(combo.id()).query(String.class).single();
        assertThat(logged).contains("2 × " + b.sku() + ", 1 × " + a.sku());
    }

    @Test
    void theLandingOnlyShowsBundlesOfItsOwnBrand() {
        Item a = product(nativa, "A", "10.00");
        Item b = product(importada, "B", "10.00");
        Bundle own = publishedBundle("Propio", null, part(a, 2));
        Bundle mixed = publishedBundle("Mixto", null, part(a, 1), part(b, 1));
        String body = browser().get(STORE + "?brand=" + nativa.slug()).expect(200).body();
        assertThat(body).contains(own.slug()).doesNotContain(mixed.slug());
    }

    @Test
    void thePanelFindsThemAndEachActionHasItsOwnPermission() {
        String name = "Cómbo " + unique();
        Bundle combo = createBundle(name);
        Result found = panel.get(BUNDLES + "?status=DRAFT&q=" + name.replace("ó", "o")).expect(200);
        assertThat(found.<Integer>json("$.total")).isEqualTo(1);
        assertThat(found.<Boolean>json("$.items[0].visible")).isFalse();
        assertThat(panel.get(BUNDLES + "?status=PUBLISHED&q=" + name).<Integer>json("$.total")).isZero();

        ApiClient editor = loggedInAdmin(createUserWith("bundles.read", "bundles.update"));
        editor.get(BUNDLES + "/" + combo.id()).expect(200);
        editor.patch(BUNDLES + "/" + combo.id() + "/price",
                Map.of("pricingMode", "SUM_OF_ITEMS", "version", 0)).expect(403, "FORBIDDEN");
        editor.post(BUNDLES + "/" + combo.id() + "/publish", Map.of("version", 0)).expect(403, "FORBIDDEN");
    }
}
