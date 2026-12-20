package bo.saludplena.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiClient.Result;
import bo.saludplena.support.ApiIntegrationTest;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** F3.01: jerarquía de categorías y objetivos de bienestar. */
class CatalogBasesIT extends ApiIntegrationTest {

    private static final String CATEGORIES = "/api/v1/admin/categories";
    private static final String GOALS = "/api/v1/admin/wellness-goals";

    private ApiClient panel;

    @BeforeEach
    void logIn() {
        panel = loggedInAdmin(createAdmin());
    }

    private String create(String parentId) {
        String slug = "c-" + UUID.randomUUID();
        Map<String, Object> body = new HashMap<>(Map.of("name", slug, "slug", slug));
        body.put("parentId", parentId);
        return panel.post(CATEGORIES, body).expect(201).json("$.id");
    }

    private Result move(ApiClient client, String id, String parentId, boolean active) {
        Map<String, Object> row = jdbc.sql("SELECT name, slug, version FROM categories WHERE id = ?")
                .param(UUID.fromString(id)).query().singleRow();
        Map<String, Object> body = new HashMap<>(row);
        body.put("parentId", parentId);
        body.put("active", active);
        return client.put(CATEGORIES + "/" + id, body);
    }

    @Test
    void aCategoryCannotEndUpInsideItself() {
        String root = create(null);
        String child = create(root);
        String grandchild = create(child);
        for (String parent : List.of(root, child, grandchild)) {
            Result result = move(panel, root, parent, true).expect(400, "VALIDATION_ERROR");
            assertThat(result.<String>json("$.fieldErrors[0].field")).isEqualTo("parentId");
        }
    }

    /** Dos movimientos válidos por separado que juntos formarían un ciclo: A dentro de B y B dentro de A. */
    @Test
    void simultaneousMovesCannotFormACycle() throws Exception {
        for (int round = 0; round < 5; round++) {
            String a = create(null);
            String b = create(null);
            ApiClient other = loggedInAdmin(createAdmin());
            try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
                List<Future<Result>> results = pool.invokeAll(List.<Callable<Result>>of(
                        () -> move(panel, a, b, true), () -> move(other, b, a, true)));
                assertThat(List.of(results.get(0).get().response().getStatus(),
                        results.get(1).get().response().getStatus())).containsExactlyInAnyOrder(200, 400);
            }
        }
    }

    @Test
    void theTreeHasThreeLevelsAtMost() {
        String root = create(null);
        String child = create(root);
        String grandchild = create(child);
        panel.post(CATEGORIES, Map.of("name", "Cuarto nivel", "slug", "cuarto-nivel", "parentId", grandchild))
                .expect(400, "VALIDATION_ERROR");
        // Mover una rama cuenta también lo que lleva dentro.
        move(panel, root, create(null), true).expect(400, "VALIDATION_ERROR");
    }

    @Test
    void categoriesWithActiveChildrenCannotBeDisabled() {
        String root = create(null);
        String child = create(root);
        move(panel, root, null, false).expect(409, "CATEGORY_HAS_CHILDREN");
        move(panel, child, root, false).expect(200);
        move(panel, root, null, false).expect(200);
        move(panel, child, root, true).expect(400, "VALIDATION_ERROR");
        assertThat(browser().get("/api/v1/public/categories").expect(200).body()).doesNotContain(slug(root));
    }

    @Test
    void thePublicTreeFollowsTheChosenOrder() {
        String root = create(null);
        String first = create(root);
        String second = create(root);
        panel.put(CATEGORIES + "/order", Map.of("parentId", root, "ids", List.of(second, first))).expect(204);
        assertThat(browser().get("/api/v1/public/categories").expect(200)
                .<List<String>>json("$[?(@.slug=='" + slug(root) + "')].children[*].slug"))
                .containsExactly(slug(second), slug(first));
        panel.put(CATEGORIES + "/order", Map.of("parentId", root, "ids", List.of(first))).expect(409, "STALE_VERSION");
    }

    @Test
    void namesCanRepeatInOtherLevelsButAddressesCannot() {
        String root = create(null);
        String name = "Cápsulas " + UUID.randomUUID();
        String slug = "capsulas-" + UUID.randomUUID();
        panel.post(CATEGORIES, Map.of("name", name, "slug", slug)).expect(201);
        panel.post(CATEGORIES, Map.of("name", name, "slug", slug, "parentId", root)).expect(400, "VALIDATION_ERROR");
        panel.post(CATEGORIES, Map.of("name", name, "slug", slug + "-2", "parentId", root)).expect(201);
        panel.post(CATEGORIES, Map.of("name", name.toUpperCase(), "slug", slug + "-3"))
                .expect(400, "VALIDATION_ERROR");
    }

    @Test
    void wellnessGoalsAreManagedAndPublished() {
        String slug = "energia-" + UUID.randomUUID();
        Result goal = panel.post(GOALS, Map.of("name", slug, "slug", slug, "icon", "ENERGY")).expect(201);
        assertThat(browser().get("/api/v1/public/wellness-goals").expect(200).<List<String>>json("$[*].slug"))
                .contains(slug);
        panel.post(GOALS, Map.of("name", slug, "slug", slug + "-2", "icon", "ENERGY")).expect(400, "VALIDATION_ERROR");
        panel.post(GOALS, Map.of("name", "X", "slug", "icono-raro", "icon", "<svg>")).expect(400);

        Map<String, Object> disabled = Map.of("name", slug, "slug", slug, "icon", "SLEEP", "active", false,
                "version", goal.<Integer>json("$.version"));
        panel.put(GOALS + "/" + goal.<String>json("$.id"), disabled).expect(200);
        panel.put(GOALS + "/" + goal.<String>json("$.id"), disabled).expect(409, "STALE_VERSION");
        assertThat(browser().get("/api/v1/public/wellness-goals").body()).doesNotContain(slug);

        List<String> ids = panel.get(GOALS).expect(200).json("$[*].id");
        panel.put(GOALS + "/order", Map.of("ids", ids)).expect(204);
    }

    private String slug(String id) {
        return jdbc.sql("SELECT slug FROM categories WHERE id = ?").param(UUID.fromString(id))
                .query(String.class).single();
    }
}
