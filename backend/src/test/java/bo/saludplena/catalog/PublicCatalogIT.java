package bo.saludplena.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.ApiClient.Result;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** F4.03: búsqueda, filtros, orden, paginación y visibilidad del catálogo público. */
class PublicCatalogIT extends ProductApiTest {

    private Result find(Brand brand, String query) {
        return browser().get(PUBLIC + "?brand=" + brand.slug() + query).expect(200);
    }

    private List<String> slugs(Brand brand, String query) {
        return find(brand, query).json("$.items[*].slug");
    }

    @Test
    void searchIgnoresAccentsAndCaseAndLooksInEveryWord() {
        Brand brand = publishedBrand();
        String word = "Z" + unique().replace("-", "");
        String category = category("Niñez " + word, null);
        Item collagen = published(brand, "Colágeno Hidrolizado", "10", category, Map.of());
        Item drink = published(brand, "Bebida", "10", category, Map.of("description", "Con colágeno y 100% natural"));

        // Primero lo que coincide en el nombre.
        for (String query : List.of("colageno", "COLÁGENO", "colágeno")) {
            assertThat(slugs(brand, "&q=" + query)).containsExactly(collagen.slug(), drink.slug());
        }
        assertThat(slugs(brand, "&q=hidrolizado colag")).containsExactly(collagen.slug());
        assertThat(slugs(brand, "&q=colageno inexistente")).isEmpty();
        assertThat(slugs(brand, "&q=" + collagen.sku().toLowerCase())).containsExactly(collagen.slug());
        // El nombre de la categoría y el de la marca también sirven para encontrar.
        assertThat(slugs(brand, "&q=ninez " + word)).hasSize(2);
        assertThat(slugs(brand, "&q=" + brand.slug())).hasSize(2);
        // Los comodines de SQL son texto normal.
        assertThat(slugs(brand, "&q=100%")).containsExactly(drink.slug());
        assertThat(slugs(brand, "&q=_")).isEmpty();
        assertThat(slugs(brand, "&q=%25%25")).isEmpty();
        assertThat(slugs(brand, "&q=' OR 1=1 --")).isEmpty();
    }

    @Test
    void filtersCombineWithAndAcrossTypesAndOrInside() {
        Brand brand = publishedBrand();
        String parent = category("Padre " + unique(), null);
        String child = category("Hija " + unique(), parent);
        String other = category("Otra " + unique(), null);
        String energy = goal();
        String sleep = goal();
        Item a = published(brand, "A", "10", child, Map.of("goalIds", List.of(energy)));
        Item b = published(brand, "B", "20", other, Map.of("goalIds", List.of(energy, sleep),
                "presentation", "POWDER", "availability", "OUT_OF_STOCK"));
        Item c = published(brand, "C", "30", other, Map.of("presentation", "DRINK"));
        String sort = "&sort=NAME";

        assertThat(slugs(brand, sort + "&category=" + slugOf("categories", parent))).containsExactly(a.slug());
        assertThat(slugs(brand, sort + "&category=" + slugOf("categories", parent) + "&category="
                + slugOf("categories", other))).containsExactly(a.slug(), b.slug(), c.slug());
        assertThat(slugs(brand, sort + "&goal=" + slugOf("wellness_goals", energy) + "&goal="
                + slugOf("wellness_goals", sleep))).containsExactly(a.slug(), b.slug());
        assertThat(slugs(brand, sort + "&goal=" + slugOf("wellness_goals", energy) + "&presentation=POWDER"))
                .containsExactly(b.slug());
        assertThat(slugs(brand, sort + "&presentation=POWDER,DRINK")).containsExactly(b.slug(), c.slug());
        // Agotado se ve: publicación y disponibilidad son independientes.
        assertThat(slugs(brand, sort + "&availability=OUT_OF_STOCK")).containsExactly(b.slug());
        assertThat(slugs(brand, sort + "&minPrice=20&maxPrice=30.00")).containsExactly(b.slug(), c.slug());
        assertThat(slugs(brand, "&category=no-existe")).isEmpty();
        assertThat(browser().get(PUBLIC + "?brand=no-existe").expect(200).<Integer>json("$.total")).isZero();
    }

    @Test
    void pagesAreStableWhenValuesTie() {
        Brand brand = publishedBrand();
        String category = category("Cat " + unique(), null);
        for (int i = 0; i < 7; i++) {
            published(brand, "Igual", "10", category, Map.of());
        }
        for (String sort : List.of("RELEVANCE", "NEWEST", "PRICE_ASC", "PRICE_DESC", "NAME")) {
            List<String> seen = new ArrayList<>();
            for (int page = 0; page < 4; page++) {
                Result result = find(brand, "&size=2&sort=" + sort + "&page=" + page);
                assertThat(result.<Integer>json("$.total")).isEqualTo(7);
                seen.addAll(result.json("$.items[*].slug"));
            }
            assertThat(seen).as(sort).hasSize(7);
            assertThat(new HashSet<>(seen)).as(sort).hasSize(7);
        }
        assertThat(find(brand, "&page=99").<List<Object>>json("$.items")).isEmpty();
        assertThat(find(brand, "&size=5000").<Integer>json("$.size")).isEqualTo(100);
        assertThat(find(brand, "").<Integer>json("$.size")).isEqualTo(24);
    }

    @Test
    void pricesAreSortedAsNumbers() {
        Brand brand = publishedBrand();
        String category = category("Cat " + unique(), null);
        Item hundred = published(brand, "Cien", "100", category, Map.of());
        Item nine = published(brand, "Nueve", "9.50", category, Map.of());
        assertThat(slugs(brand, "&sort=PRICE_ASC")).containsExactly(nine.slug(), hundred.slug());
        assertThat(slugs(brand, "&sort=PRICE_DESC")).containsExactly(hundred.slug(), nine.slug());
        assertThat(slugs(brand, "&sort=NEWEST")).containsExactly(nine.slug(), hundred.slug());
    }

    @Test
    void invalidFiltersAreRejectedWithoutErrors() {
        for (String query : List.of("sort=price", "presentation=X", "minPrice=-1", "minPrice=1e999999999",
                "maxPrice=abc", "page=x", "q=" + "a".repeat(101))) {
            browser().get(PUBLIC + "?" + query).expect(400);
        }
        browser().get(PUBLIC + "?page=-5&size=0").expect(200);
    }

    @Test
    void nothingUnpublishedIsPublic() {
        Brand brand = publishedBrand();
        String category = category("Cat " + unique(), null);
        Item visible = published(brand, "Visible", "10", category, Map.of());
        Item draft = create(brand, "Borrador", "10");
        edit(draft, Map.of("categoryId", category)).expect(200);
        Item archived = published(brand, "Archivado", "10", category, Map.of());
        act(archived, "archive").expect(200);
        assertThat(slugs(brand, "")).containsExactly(visible.slug());
        Result detail = browser().get(PUBLIC + "/" + visible.slug()).expect(200);
        assertThat(detail.<List<Object>>json("$.related")).isEmpty();
        browser().get(PUBLIC + "/" + draft.slug()).expect(404, "NOT_FOUND");
        browser().get(PUBLIC + "/" + archived.slug()).expect(404, "NOT_FOUND");

        // Retirar la marca oculta sus productos; publicarla de nuevo los devuelve.
        brandAction(brand, "unpublish").expect(200);
        browser().get(PUBLIC + "/" + visible.slug()).expect(404, "NOT_FOUND");
        assertThat(slugs(brand, "")).isEmpty();
        assertThat(browser().get(PUBLIC + "?size=100").body()).doesNotContain(visible.slug());
        brandAction(brand, "publish").expect(200);
        browser().get(PUBLIC + "/" + visible.slug()).expect(200);
    }

    @Test
    void theDetailShowsCompleteInformationAndNothingInternal() {
        Brand brand = brand("USD", "9.80");
        publish(brand);
        String parent = category("Padre " + unique(), null);
        String child = category("Hija " + unique(), parent);
        String shared = goal();
        Item item = published(brand, "Producto", "12.35", child, Map.of("goalIds", List.of(shared),
                "netContent", "60 cápsulas", "warnings", "Consulta a tu médico", "allergens", "Soya",
                "images", List.of(Map.of("imageId", photo()), Map.of("imageId", otherPhoto(), "alt", "Reverso"))));
        Brand other = publishedBrand();
        Item sameGoal = published(other, "Mismo objetivo", "5", category("X " + unique(), null),
                Map.of("goalIds", List.of(shared)));
        Item sameBoth = published(other, "Ambos", "5", child, Map.of("goalIds", List.of(shared)));

        Result detail = browser().get(PUBLIC + "/" + item.slug()).expect(200);
        assertThat(detail.<String>json("$.price")).isEqualTo("121.03");
        assertThat(detail.<String>json("$.currency")).isEqualTo("BOB");
        assertThat(detail.<List<String>>json("$.categories[*].slug"))
                .containsExactly(slugOf("categories", parent), slugOf("categories", child));
        assertThat(detail.<List<String>>json("$.images[*].alt")).containsExactly("Producto", "Reverso");
        assertThat(detail.<String>json("$.allergens")).isEqualTo("Soya");
        assertThat(detail.<List<String>>json("$.related[*].slug")).containsExactly(sameBoth.slug(), sameGoal.slug());
        assertThat(detail.body()).doesNotContain("12.35", "basePrice", "9.8", "version", item.id(), "foto.png");
        String list = find(brand, "").body();
        assertThat(list).contains("121.03").doesNotContain("12.35", "basePrice", item.id(), "foto.png");
    }
}
