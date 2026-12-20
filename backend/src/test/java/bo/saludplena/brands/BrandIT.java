package bo.saludplena.brands;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiClient.Result;
import bo.saludplena.support.ApiIntegrationTest;
import bo.saludplena.support.TestImages;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** F3.01, F3.03 y F3.04: datos, tema, secciones, publicación, orden y tipo de cambio de las marcas. */
class BrandIT extends ApiIntegrationTest {

    private static final String BRANDS = "/api/v1/admin/brands";
    private static final String PUBLIC = "/api/v1/public/brands";

    private ApiClient panel;

    @BeforeEach
    void logIn() {
        panel = loggedInAdmin(createAdmin());
    }

    private record TestBrand(String id, String name, String slug) {

        String path(String suffix) {
            return BRANDS + "/" + id + suffix;
        }
    }

    private TestBrand create(String currency, String rate) {
        String slug = "marca-" + UUID.randomUUID();
        Map<String, Object> body = new HashMap<>(Map.of("name", "Prueba " + slug, "slug", slug,
                "priceCurrency", currency));
        if (rate != null) {
            body.put("exchangeRate", rate);
        }
        return new TestBrand(panel.post(BRANDS, body).expect(201).json("$.id"), "Prueba " + slug, slug);
    }

    private int version(TestBrand brand) {
        return version("brands", UUID.fromString(brand.id()));
    }

    private Map<String, Object> data(TestBrand brand, Map<String, Object> changes) {
        Map<String, Object> body = new HashMap<>(Map.of("name", brand.name(), "slug", brand.slug(),
                "version", version(brand)));
        body.putAll(changes);
        return body;
    }

    private Result change(TestBrand brand, String action) {
        return panel.post(brand.path(action), Map.of("version", version(brand)));
    }

    private String upload(String purpose, int width, int height) {
        return panel.upload(purpose, "imagen.png", TestImages.png(width, height)).expect(201).json("$.id");
    }

    private TestBrand published() {
        TestBrand brand = create("BOB", null);
        panel.put(brand.path(""), data(brand, Map.of("description", "Texto de prueba",
                "logoId", upload("LOGO", 400, 200)))).expect(200);
        change(brand, "/publish").expect(200);
        return brand;
    }

    private static Map<String, Object> theme(Map<String, Object> changes) {
        Map<String, Object> theme = new HashMap<>(Map.of("primaryColor", "#7A1F5C", "secondaryColor", "#6B7280",
                "accentColor", "#B45309", "backgroundColor", "#FFFFFF", "textColor", "#1A2433",
                "font", "SERIF", "radius", "LARGE"));
        theme.putAll(changes);
        return theme;
    }

    @Test
    void newBrandsAreDraftsWithANeutralTheme() {
        TestBrand brand = create("USD", "9.80");
        Result detail = panel.get(brand.path("")).expect(200);
        assertThat(detail.<String>json("$.status")).isEqualTo("DRAFT");
        assertThat(detail.<String>json("$.exchangeRate")).isEqualTo("9.8000");
        assertThat(detail.<List<Object>>json("$.theme.checks")).isEmpty();
        assertThat(detail.<List<Object>>json("$.sections")).isEmpty();
        browser().get(PUBLIC + "/" + brand.slug()).expect(404);
    }

    @Test
    void namesAndAddressesAreUnique() {
        TestBrand brand = create("BOB", null);
        Result sameName = panel.post(BRANDS, Map.of("name", brand.name().toUpperCase(), "slug", "otra-direccion",
                "priceCurrency", "BOB")).expect(400, "VALIDATION_ERROR");
        assertThat(sameName.<String>json("$.fieldErrors[0].field")).isEqualTo("name");
        Result sameSlug = panel.post(BRANDS, Map.of("name", "Otra " + brand.slug(), "slug", brand.slug(),
                "priceCurrency", "BOB")).expect(400, "VALIDATION_ERROR");
        assertThat(sameSlug.<String>json("$.fieldErrors[0].field")).isEqualTo("slug");
        for (String slug : List.of("Con-Mayusculas", "con espacio", "tílde", "-guion", "doble--guion", "../x", "a")) {
            panel.post(BRANDS, Map.of("name", "X", "slug", slug, "priceCurrency", "BOB"))
                    .expect(400, "VALIDATION_ERROR");
        }
    }

    @Test
    void publishingRequiresDescriptionAndLogo() {
        TestBrand brand = create("BOB", null);
        Result missing = change(brand, "/publish").expect(409, "NOT_READY_TO_PUBLISH");
        assertThat(missing.<List<String>>json("$.fieldErrors[*].field")).containsExactly("description", "logoId");

        panel.put(brand.path(""), data(brand, Map.of("description", "Texto de prueba",
                "logoId", upload("LOGO", 400, 200)))).expect(200);
        change(brand, "/publish").expect(200);

        Result detail = browser().get(PUBLIC + "/" + brand.slug()).expect(200);
        assertThat(detail.<String>json("$.name")).isEqualTo(brand.name());
        assertThat(detail.<List<Object>>json("$.logo.sources")).isNotEmpty();
        assertThat(detail.body()).doesNotContain("exchangeRate", "priceCurrency", "status", brand.id());
        assertThat(browser().get(PUBLIC).expect(200).<List<String>>json("$[*].slug")).contains(brand.slug());
    }

    @Test
    void onlyDraftsAreArchivedAndArchivedBrandsAreHidden() {
        TestBrand brand = published();
        change(brand, "/archive").expect(409, "INVALID_STATUS");
        change(brand, "/unpublish").expect(200);
        browser().get(PUBLIC + "/" + brand.slug()).expect(404);
        change(brand, "/archive").expect(200);
        change(brand, "/publish").expect(409, "INVALID_STATUS");
        assertThat(change(brand, "/restore").expect(200).<String>json("$.status")).isEqualTo("DRAFT");
    }

    @Test
    void oldAddressesOfPublishedBrandsLeadToTheCurrentOne() {
        TestBrand brand = published();
        String newSlug = brand.slug() + "-nueva";
        panel.put(brand.path(""), data(brand, Map.of("slug", newSlug, "description", "Texto"))).expect(200);
        assertThat(browser().get(PUBLIC + "/" + brand.slug()).expect(200).<String>json("$.slug")).isEqualTo(newSlug);

        Result taken = panel.post(BRANDS, Map.of("name", "Otra " + newSlug, "slug", brand.slug(),
                "priceCurrency", "BOB")).expect(400, "VALIDATION_ERROR");
        assertThat(taken.<String>json("$.fieldErrors[0].field")).isEqualTo("slug");

        // Volver a la dirección anterior no deja una redirección en círculo.
        panel.put(brand.path(""), data(brand, Map.of("slug", brand.slug(), "description", "Texto"))).expect(200);
        assertThat(browser().get(PUBLIC + "/" + newSlug).expect(200).<String>json("$.slug")).isEqualTo(brand.slug());
        assertThat(browser().get(PUBLIC + "/" + brand.slug()).expect(200).<String>json("$.slug"))
                .isEqualTo(brand.slug());
    }

    @Test
    void themesAcceptOnlyValidatedValuesAndWarnAboutContrast() {
        TestBrand brand = create("BOB", null);
        Result saved = panel.put(brand.path("/theme"), Map.of("version", version(brand),
                "theme", theme(Map.of("textColor", "#CCCCCC")))).expect(200);
        assertThat(saved.<String>json("$.theme.primaryColor")).isEqualTo("#7a1f5c");
        assertThat(saved.<List<String>>json("$.theme.checks[*].code")).containsExactly("TEXT_CONTRAST");

        for (Map<String, Object> invalid : List.<Map<String, Object>>of(Map.of("primaryColor", "red"),
                Map.of("primaryColor", "#fff"), Map.of("textColor", "#000000;}"), Map.of("font", "Comic Sans"))) {
            panel.put(brand.path("/theme"), Map.of("version", version(brand), "theme", theme(invalid))).expect(400);
        }
        Result preview = panel.post(BRANDS + "/theme-check", theme(Map.of("primaryColor", "#0053A6"))).expect(200);
        assertThat(preview.<List<String>>json("$[*].code")).containsExactly("PRIMARY_TOO_SIMILAR");
    }

    @Test
    void imagesMustMatchTheirUse() {
        TestBrand brand = create("BOB", null);
        String favicon = upload("FAVICON", 128, 128);
        Result result = panel.put(brand.path(""), data(brand, Map.of("logoId", favicon)))
                .expect(400, "VALIDATION_ERROR");
        assertThat(result.<String>json("$.fieldErrors[0].field")).isEqualTo("logoId");
        assertThat(panel.put(brand.path("/theme"), Map.of("version", version(brand),
                "theme", theme(Map.of("faviconId", favicon)))).expect(200).<String>json("$.theme.favicon.id"))
                .isEqualTo(favicon);
    }

    @Test
    void sectionsAreSavedInOrderAndOnlyEnabledOnesArePublic() {
        TestBrand brand = published();
        Map<String, Object> hero = Map.of("type", "HERO", "title", "Hola", "enabled", true,
                "desktopImageId", upload("BANNER_DESKTOP", 1920, 960),
                "mobileImageId", upload("BANNER_MOBILE", 1080, 1350), "imageAlt", "Personas al aire libre");
        Map<String, Object> story = Map.of("type", "STORY", "title", "<b>Historia</b>", "body", "Texto",
                "enabled", false);
        Map<String, Object> faq = Map.of("type", "FAQ", "title", "Dudas", "enabled", true,
                "items", List.of(Map.of("question", "¿Cómo compro?", "answer", "Por WhatsApp.")));

        Result saved = panel.put(brand.path("/sections"), Map.of("version", version(brand),
                "sections", List.of(hero, story, faq))).expect(200);
        assertThat(saved.<List<String>>json("$.sections[*].type")).containsExactly("HERO", "STORY", "FAQ");
        assertThat(saved.<String>json("$.sections[2].items[0].question")).isEqualTo("¿Cómo compro?");

        Result shown = browser().get(PUBLIC + "/" + brand.slug()).expect(200);
        assertThat(shown.<List<String>>json("$.sections[*].type")).containsExactly("HERO", "FAQ");
        assertThat(shown.<List<Object>>json("$.sections[0].mobileImage.sources")).isNotEmpty();

        assertThat(shown.<List<String>>json("$.hiddenTypes")).containsExactly("STORY");
        assertThat(shown.<List<String>>json("$.sections[*].title")).doesNotContain("<b>Historia</b>");

        Result reordered = panel.put(brand.path("/sections"), Map.of("version", version(brand),
                "sections", List.of(faq, hero))).expect(200);
        assertThat(reordered.<List<String>>json("$.sections[*].type")).containsExactly("FAQ", "HERO");
    }

    @Test
    void sectionVariantsSurviveReloadAndValidateListsAndSingletons() {
        TestBrand brand = published();
        List<String> types = List.of("BANNER", "HIGHLIGHTS", "STEPS", "STATS", "CONTACT", "BUNDLES",
                "SPOTLIGHT", "NEWEST");
        var sections = types.stream().map(type -> Map.of("type", type, "enabled", true, "title", "Título",
                "buttonLabel", "Consultar", "items", List.of(Map.of("question", " Uno ", "answer", " Dos ")))).toList();
        panel.put(brand.path("/sections"), Map.of("version", version(brand), "sections", sections)).expect(200);
        Result shown = browser().get(PUBLIC + "/" + brand.slug()).expect(200);
        assertThat(shown.<List<String>>json("$.sections[*].type")).containsExactlyElementsOf(types);
        assertThat(shown.<String>json("$.sections[2].items[0].answer")).isEqualTo("Dos");
        assertThat(shown.<String>json("$.sections[4].buttonLabel")).isEqualTo("Consultar");
        assertThat(shown.<List<Object>>json("$.sections[4].items")).isEmpty();
        assertSectionError(brand, "sections[0].items",
                List.of(Map.of("type", "STEPS", "title", "Pasos", "enabled", true)));
        Map<String, Object> combos = Map.of("type", "BUNDLES", "enabled", true);
        assertSectionError(brand, "sections[1].type", List.of(combos, combos));
    }

    @Test
    void videosKeepOnlyTheirCanonicalLinkAndSpotlightsTheirProduct() {
        TestBrand brand = published();
        Map<String, Object> video = Map.of("type", "VIDEO", "title", "Conócenos", "enabled", true,
                "videoUrl", "https://youtu.be/aB3_-xYz901?si=rastreo");
        Map<String, Object> spotlight = Map.of("type", "SPOTLIGHT", "enabled", true, "buttonLabel", "Ver ficha",
                "items", List.of(Map.of("question", "28 sobres", "answer", "Uno al día")));
        panel.put(brand.path("/sections"), Map.of("version", version(brand),
                "sections", List.of(video, video, spotlight, spotlight))).expect(200);
        Result shown = browser().get(PUBLIC + "/" + brand.slug()).expect(200);
        assertThat(shown.<List<String>>json("$.sections[*].type"))
                .containsExactly("VIDEO", "VIDEO", "SPOTLIGHT", "SPOTLIGHT");
        assertThat(shown.<String>json("$.sections[0].videoUrl"))
                .isEqualTo("https://www.youtube.com/watch?v=aB3_-xYz901");
        assertThat(shown.<String>json("$.sections[2].buttonLabel")).isEqualTo("Ver ficha");
        assertThat(shown.<String>json("$.sections[2].items[0].question")).isEqualTo("28 sobres");

        assertSectionError(brand, "sections[0].videoUrl",
                List.of(Map.of("type", "VIDEO", "title", "X", "enabled", true)));
        assertSectionError(brand, "sections[0].videoUrl", List.of(Map.of("type", "VIDEO", "title", "X",
                "enabled", true, "videoUrl", "https://www.youtube.com/@canal")));
        assertSectionError(brand, "sections[0].productSlug",
                List.of(Map.of("type", "SPOTLIGHT", "enabled", true, "productSlug", "no-es-de-la-marca")));
    }

    @Test
    void incompleteSectionsAreRejectedWithTheirField() {
        TestBrand brand = create("BOB", null);
        assertSectionError(brand, "sections[0].title", List.of(Map.of("type", "HERO", "enabled", true)));
        assertSectionError(brand, "sections[0].body",
                List.of(Map.of("type", "STORY", "title", "X", "enabled", true)));
        assertSectionError(brand, "sections[0].items", List.of(Map.of("type", "FAQ", "enabled", true)));
        assertSectionError(brand, "sections[0].imageAlt", List.of(Map.of("type", "HERO", "title", "X",
                "enabled", true, "desktopImageId", upload("BANNER_DESKTOP", 1200, 600))));
        Map<String, Object> hero = Map.of("type", "HERO", "title", "X", "enabled", true);
        assertSectionError(brand, "sections[1].type", List.of(hero, hero));
    }

    private void assertSectionError(TestBrand brand, String field, List<Map<String, Object>> sections) {
        Result result = panel.put(brand.path("/sections"), Map.of("version", version(brand),
                "sections", sections)).expect(400, "VALIDATION_ERROR");
        assertThat(result.<String>json("$.fieldErrors[0].field")).isEqualTo(field);
    }

    @Test
    void simultaneousEditionsDoNotOverwriteEachOther() {
        TestBrand brand = create("BOB", null);
        Map<String, Object> opened = data(brand, Map.of("tagline", "Segunda"));
        panel.put(brand.path(""), data(brand, Map.of("tagline", "Primera"))).expect(200);
        panel.put(brand.path(""), opened).expect(409, "STALE_VERSION");
        assertThat(panel.get(brand.path("")).<String>json("$.tagline")).isEqualTo("Primera");
    }

    @Test
    void exchangeRateChangesAreConfirmedRecordedAndAudited() {
        TestBrand brand = create("USD", "9.80");
        String rate = brand.path("/exchange-rate");
        Result preview = panel.post(rate + "/preview", Map.of("exchangeRate", "12.00")).expect(200);
        assertThat(preview.<String>json("$.variationPercent")).isEqualTo("22.45");
        assertThat(preview.<Boolean>json("$.requiresConfirmation")).isTrue();
        assertThat(panel.get(brand.path("")).<String>json("$.exchangeRate")).isEqualTo("9.8000");

        panel.put(rate, change("12.00", false, version(brand))).expect(409, "LARGE_RATE_CHANGE");
        panel.put(rate, change("12.00", true, version(brand))).expect(200);
        // 12 → 9,60 es exactamente un 20 %: no pide la confirmación adicional.
        panel.put(rate, change("9.6", false, version(brand))).expect(200);

        Result history = panel.get(rate + "/history").expect(200);
        assertThat(history.<List<String>>json("$[*].newRate")).containsExactly("9.6000", "12.0000");
        assertThat(history.<String>json("$[1].oldRate")).isEqualTo("9.8000");
        assertThat(jdbc.sql("""
                SELECT count(*) FROM audit_logs WHERE action = 'brand.exchange_rate_changed' AND resource_id = ?
                """).param(brand.id()).query(Long.class).single()).isEqualTo(2);
    }

    private static Map<String, Object> change(String rate, boolean confirmed, int version) {
        return Map.of("exchangeRate", rate, "confirmLargeChange", confirmed, "version", version,
                "reason", "Prueba");
    }

    @Test
    void invalidExchangeRatesAreRejected() {
        TestBrand brand = create("USD", "9.80");
        for (String invalid : List.of("0", "-1", "9.12345", "0.00001", "10000", "nueve")) {
            panel.put(brand.path("/exchange-rate"), change(invalid, true, version(brand))).expect(400);
        }
        panel.put(brand.path("/exchange-rate"), change("9.8", true, version(brand))).expect(400, "VALIDATION_ERROR");
        panel.post(BRANDS, Map.of("name", "Sin cambio", "slug", "sin-cambio", "priceCurrency", "USD"))
                .expect(400, "VALIDATION_ERROR");
        TestBrand bolivianos = create("BOB", null);
        panel.put(bolivianos.path("/exchange-rate"), change("2", true, version(bolivianos)))
                .expect(409, "BRAND_USES_BOB");
    }

    @Test
    void settingTheExchangeRateNeedsItsOwnPermission() {
        ApiClient editor = loggedInAdmin(createUserWith("brands.read", "brands.create", "brands.update"));
        editor.post(BRANDS, Map.of("name", "Dólares", "slug", "dolares", "priceCurrency", "USD",
                "exchangeRate", "9.8")).expect(403, "FORBIDDEN");
        TestBrand brand = create("USD", "9.80");
        editor.put(brand.path("/exchange-rate"), change("9.9", true, version(brand))).expect(403, "FORBIDDEN");
        editor.post(brand.path("/publish"), Map.of("version", version(brand))).expect(403, "FORBIDDEN");
    }

    @Test
    void theOrderIsSharedWithTheStoreAndDoesNotInvalidateEditions() {
        TestBrand first = published();
        TestBrand second = published();
        panel.put(first.path("/sections"), Map.of("version", version(first), "sections", List.of(Map.of(
                "type", "FAQ", "enabled", true, "items", List.of(Map.of("question", "¿?", "answer", "Sí."))))))
                .expect(200);
        int version = version(first);
        List<String> ids = new ArrayList<>(panel.get(BRANDS).expect(200).<List<String>>json("$[*].id"));
        Collections.reverse(ids);
        panel.put(BRANDS + "/order", Map.of("ids", ids)).expect(204);

        assertThat(panel.get(BRANDS).<List<String>>json("$[*].id")).isEqualTo(ids);
        List<String> shown = browser().get(PUBLIC).json("$[*].slug");
        assertThat(shown.indexOf(second.slug())).isLessThan(shown.indexOf(first.slug()));
        assertThat(version(first)).isEqualTo(version);

        panel.put(BRANDS + "/order", Map.of("ids", ids.subList(1, ids.size()))).expect(409, "STALE_VERSION");
    }
}
