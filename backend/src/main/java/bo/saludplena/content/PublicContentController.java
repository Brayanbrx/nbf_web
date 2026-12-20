package bo.saludplena.content;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/public")
@Tag(name = "Sitio público")
class PublicContentController {

    private final ContentService content;

    private final HomeService home;

    PublicContentController(ContentService content, HomeService home) {
        this.home = home;
        this.content = content;
    }

    @GetMapping("/home")
    @Operation(summary = "Aspecto y secciones visibles de la página de inicio")
    HomeService.PublicHome home() {
        return home.published();
    }

    @GetMapping("/settings")
    @Operation(summary = "Nombre, contacto, redes, textos, reglas de los pedidos y páginas publicadas")
    ContentService.PublicSettings settings() {
        return content.publicSettings();
    }

    @GetMapping("/pages/{slug}")
    @Operation(summary = "Página legal publicada")
    ContentService.PublicPage page(@PathVariable String slug) {
        return content.publicPage(slug);
    }
}
