package bo.saludplena.content;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.ApiIntegrationTest;
import bo.saludplena.support.TestImages;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.annotation.Transactional;

class HomeIT extends ApiIntegrationTest {
    @PersistenceContext
    EntityManager entityManager;

    private static final String HOME = "/api/v1/admin/settings/home";
    private static final String PUBLIC = "/api/v1/public/home";
    private static final Map<String, String> THEME = Map.of("primaryColor", "#123456", "secondaryColor", "#349044",
            "accentColor", "#349044", "backgroundColor", "#ffffff", "textColor", "#111111",
            "font", "FIGTREE", "radius", "MEDIUM");

    @Test
    @Transactional
    void savesLayoutAndSharedTextsWithoutPublishingHiddenBlocks() {
        var editor = loggedInAdmin(createAdmin());
        var original = editor.get(HOME).expect(200);
        assertThat(original.<List<String>>json("$.sections[*].type"))
                .containsExactly("HERO", "GOALS", "BRANDS", "FEATURED", "NEWEST", "BUNDLES", "BUY_STEPS");
        int version = original.json("$.version");
        var body = Map.of("version", version, "theme", THEME, "sections", List.of(
                Map.of("type", "BRANDS", "enabled", true, "items", List.of()),
                Map.of("type", "BANNER", "enabled", false, "items", List.of(), "title", "Reservado"),
                Map.of("type", "HERO", "enabled", true, "items", List.of(), "title", "Nuevo", "body", "Presentación"),
                Map.of("type", "VIDEO", "enabled", true, "items", List.of(), "title", "Video",
                        "videoUrl", "https://youtu.be/abcdefghijk")));
        editor.put(HOME, body).expect(200);
        entityManager.clear();
        assertThat(editor.get(HOME).expect(200).<String>json("$.sections[1].title")).isEqualTo("Reservado");
        var page = browser().get(PUBLIC).expect(200);
        assertThat(page.<List<String>>json("$.sections[*].type")).containsExactly("BRANDS", "HERO", "VIDEO");
        assertThat(page.<String>json("$.sections[2].videoUrl")).isEqualTo("https://www.youtube.com/watch?v=abcdefghijk");
        assertThat(page.<String>json("$.theme.primaryColor")).isEqualTo("#123456");
        assertThat(editor.get("/api/v1/admin/settings/texts").expect(200).<String>json("$.heroTitle")).isEqualTo("Nuevo");
        editor.put(HOME, body).expect(409);
    }

    @Test
    @Transactional
    void onlyPublishesImageVariantsAndKeepsHiddenHeroOutOfSettings() {
        var editor = loggedInAdmin(createAdmin());
        int version = editor.get(HOME).expect(200).json("$.version");
        String desktop = editor.upload("BANNER_DESKTOP", "ancha.jpg", TestImages.jpeg(1200, 500)).expect(201).json("$.id");
        String mobile = editor.upload("BANNER_MOBILE", "alta.jpg", TestImages.jpeg(600, 800)).expect(201).json("$.id");
        editor.put(HOME, Map.of("version", version, "theme", THEME, "sections", List.of(
                Map.of("type", "HERO", "enabled", false, "items", List.of(), "title", "Oculto", "body", "Borrador"),
                Map.of("type", "BANNER", "enabled", true, "items", List.of(), "title", "Campaña",
                        "desktopImageId", desktop, "mobileImageId", mobile, "imageAlt", "Dos productos")))).expect(200);
        entityManager.clear();
        var page = browser().get(PUBLIC).expect(200);
        assertThat(page.<Integer>json("$.sections[0].desktopImage.width")).isEqualTo(1200);
        assertThat(page.<Integer>json("$.sections[0].mobileImage.width")).isEqualTo(600);
        assertThat(page.<Map<String, Object>>json("$.sections[0].desktopImage")).doesNotContainKeys("id", "originalName");
        assertThat(browser().get("/api/v1/public/settings").expect(200).<String>json("$.texts.heroText")).isEmpty();
        assertThat(editor.get(HOME).expect(200).<String>json("$.heroText")).isEqualTo("Borrador");
    }

    @Test
    void validatesSectionsImagesAndTheme() {
        var editor = loggedInAdmin(createAdmin());
        int version = editor.get(HOME).expect(200).json("$.version");
        var brands = Map.of("type", "BRANDS", "enabled", true, "items", List.of());
        for (var invalid : List.of(brands,
                Map.of("type", "VIDEO", "enabled", true, "items", List.of(), "title", "Test", "videoUrl", "https://example.org"),
                Map.of("type", "BANNER", "enabled", true, "items", List.of(), "title", "Test", "desktopImageId", UUID.randomUUID()),
                Map.of("type", "HERO", "enabled", true, "items", List.of(), "title", "Test"))) {
            editor.put(HOME, Map.of("version", version, "theme", THEME, "sections", List.of(brands, invalid))).expect(400);
        }
        editor.put(HOME, Map.of("version", version, "theme", THEME, "sections", List.of())).expect(400);
        var bad = new java.util.HashMap<>(THEME);
        bad.put("textColor", "url(test)");
        editor.put(HOME, Map.of("version", version, "theme", bad, "sections", List.of(brands))).expect(400);
    }
}
