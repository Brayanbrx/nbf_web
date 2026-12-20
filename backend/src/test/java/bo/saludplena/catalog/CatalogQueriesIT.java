package bo.saludplena.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.QueryCounter;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;

/** F4.03: el número de consultas no depende de cuántos productos se muestran (sin N+1). */
@Import(CatalogQueriesIT.Config.class)
class CatalogQueriesIT extends ProductApiTest {

    @TestConfiguration(proxyBeanMethods = false)
    static class Config {

        @Bean
        static QueryCounter queryCounter() {
            return new QueryCounter();
        }
    }

    @Autowired
    private QueryCounter queries;

    @Test
    void theNumberOfQueriesDoesNotGrowWithTheResults() {
        Brand brand = publishedBrand();
        String category = category("Categoría", null);
        Item first = published(brand, "Uno", "10", category, Map.of());
        published(brand, "Dos", "10", category, Map.of());
        List<String> paths = List.of(PUBLIC + "?brand=" + brand.slug(), PUBLIC + "/" + first.slug());
        String admin = PRODUCTS + "?brandId=" + brand.id();
        List<List<String>> before = List.of(during(paths.get(0)), during(paths.get(1)), duringAdmin(admin));

        for (int i = 0; i < 3; i++) {
            published(brand, "Otro " + i, "10", category,
                    Map.of("images", List.of(Map.of("imageId", photo()), Map.of("imageId", otherPhoto()))));
        }
        assertThat(browser().get(paths.get(0)).expect(200).<Integer>json("$.items.length()")).isEqualTo(5);
        assertThat(browser().get(paths.get(1)).expect(200).<Integer>json("$.related.length()")).isEqualTo(4);

        assertThat(before).allMatch(sql -> !sql.isEmpty());
        assertThat(List.of(during(paths.get(0)), during(paths.get(1)), duringAdmin(admin))).isEqualTo(before);
    }

    private List<String> during(String path) {
        return queries.during(() -> browser().get(path).expect(200));
    }

    private List<String> duringAdmin(String path) {
        return queries.during(() -> panel.get(path).expect(200));
    }
}
