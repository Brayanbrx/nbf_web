package bo.saludplena.catalog;

import bo.saludplena.analytics.InterestService;
import bo.saludplena.catalog.ProductSearchRepository.Sort;
import bo.saludplena.shared.web.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.Set;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Solo productos publicados de marcas publicadas. El único precio que devuelve está en bolivianos. */
@RestController
@RequestMapping("/api/v1/public")
@Tag(name = "Catálogo público")
class PublicProductController {

    /** Como texto: un exponente enorme («1e999999999») no debe llegar a convertirse en número. */
    private static final String AMOUNT = "[0-9]{1,7}(\\.[0-9]{1,2})?";
    private static final int MAX_VALUES = 50;

    private final ProductCatalog catalog;
    private final InterestService interest;

    PublicProductController(ProductCatalog catalog, InterestService interest) {
        this.catalog = catalog;
        this.interest = interest;
    }

    @GetMapping("/products")
    @Operation(summary = "Catálogo: los filtros se combinan con AND, y los valores de un mismo filtro con OR")
    PageResponse<ProductViews.PublicCard> list(
            @RequestParam(required = false) @Size(max = SearchTerms.MAX_LENGTH) String q,
            @RequestParam(defaultValue = "") @Size(max = MAX_VALUES) List<String> brand,
            @RequestParam(defaultValue = "") @Size(max = MAX_VALUES) List<String> category,
            @RequestParam(defaultValue = "") @Size(max = MAX_VALUES) List<String> goal,
            @RequestParam(defaultValue = "") Set<Presentation> presentation,
            @RequestParam(defaultValue = "") Set<Availability> availability,
            @RequestParam(required = false) @Pattern(regexp = AMOUNT) String minPrice,
            @RequestParam(required = false) @Pattern(regexp = AMOUNT) String maxPrice,
            @RequestParam(defaultValue = "RELEVANCE") Sort sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = PageResponse.DEFAULT_SIZE) int size) {
        var result = catalog.page(new ProductCatalog.Query(q, brand, category, goal, presentation, availability,
                amount(minPrice), amount(maxPrice), sort), page, size);
        // Con filtros puestos, no encontrar nada no dice que falte el producto.
        boolean filtered = !(brand.isEmpty() && category.isEmpty() && goal.isEmpty() && presentation.isEmpty()
                && availability.isEmpty() && minPrice == null && maxPrice == null);
        if (result.total() == 0 && page == 0 && q != null && !filtered) {
            interest.searchMissed(q);
        }
        return result;
    }

    @GetMapping("/products/{slug}")
    @Operation(summary = "Ficha con relacionados; acepta direcciones antiguas y devuelve la vigente")
    ProductViews.PublicDetail get(@PathVariable String slug) {
        return catalog.get(slug);
    }

    @GetMapping("/featured-products")
    @Operation(summary = "Destacados de toda la tienda, alternando las marcas")
    List<ProductViews.PublicCard> featured() {
        return catalog.featured();
    }

    @GetMapping("/brands/{slug}/featured-products")
    @Operation(summary = "Destacados publicados de una marca, en el orden elegido")
    List<ProductViews.PublicCard> featured(@PathVariable String slug) {
        return catalog.featured(slug);
    }

    private static BigDecimal amount(String value) {
        return value == null ? null : new BigDecimal(value);
    }
}
