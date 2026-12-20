package bo.saludplena.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;

class SitemapIT extends ProductApiTest {
    @Test
    void onlyPublicUrlsAndNoIndexByDefault() {
        var brand = publishedBrand();
        var other = brand("BOB", null);
        var category = category("Sección " + unique(), null);
        var live = published(brand, "Público", "15", category, Map.of());
        var hidden = published(other, "Privado", "15", category, Map.of());
        var draft = create(brand, "Borrador", null);
        var client = browser();
        String path = "/api/v1/public/sitemap.xml";
        assertThat(client.get(path).expect(200).body()).contains("/marcas/" + brand.slug(), "/productos/" + live.slug())
                .doesNotContain(other.slug(), hidden.slug(), draft.slug(), "/admin", "/pedido", "/mi-cuenta", "/checkout");
        act(live, "archive").expect(200);
        assertThat(client.get(path).expect(200).body()).doesNotContain(live.slug());
        assertThat(client.get("/api/v1/public/robots.txt").expect(200).body()).contains("Disallow: /\n");
    }
}
