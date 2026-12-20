package bo.saludplena.brands;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Solo marcas publicadas. Nunca devuelve tipo de cambio, estado ni identificadores internos. */
@RestController
@RequestMapping("/api/v1/public/brands")
@Tag(name = "Catálogo público")
class PublicBrandController {

    private final BrandService brands;

    PublicBrandController(BrandService brands) {
        this.brands = brands;
    }

    @GetMapping
    @Operation(summary = "Marcas publicadas")
    List<BrandViews.PublicSummary> list() {
        return brands.published();
    }

    @GetMapping("/{slug}")
    @Operation(summary = "Tema y contenido de una marca; acepta direcciones antiguas y devuelve la vigente")
    BrandViews.PublicDetail get(@PathVariable String slug) {
        return brands.published(slug);
    }
}
