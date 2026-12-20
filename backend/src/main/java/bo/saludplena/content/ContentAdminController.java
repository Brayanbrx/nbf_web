package bo.saludplena.content;

import bo.saludplena.content.ContentService.PageView;
import bo.saludplena.content.ContentService.SettingsView;
import bo.saludplena.content.ContentService.TextsView;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
@Tag(name = "Contenido y ajustes")
class ContentAdminController {

    /** Se acepta vacío («sin dato»). Cada red solo admite su propio dominio: no es un campo para enlaces libres. */
    record UpdateSettingsRequest(
            @NotBlank @Size(max = 60) String siteName,
            @Pattern(regexp = "\\s*|[1-9][0-9]{7,14}",
                    message = "Escribe el número con código de país y solo dígitos. Por ejemplo, 59170000000.")
            String whatsapp,
            @Size(max = 254) @Email(message = "Escribe un correo válido.") String email,
            @Size(max = 80) String city,
            @Size(max = 200) String address,
            @Size(max = 300) String openingHours,
            @Size(max = 2000) String about,
            @Size(max = 200) @Pattern(regexp = "\\s*|https://([a-z-]+\\.)?facebook\\.com/\\S+",
                    message = "Pega la dirección completa: https://www.facebook.com/…") String facebookUrl,
            @Size(max = 200) @Pattern(regexp = "\\s*|https://([a-z-]+\\.)?instagram\\.com/\\S+",
                    message = "Pega la dirección completa: https://www.instagram.com/…") String instagramUrl,
            @Size(max = 200) @Pattern(regexp = "\\s*|https://([a-z-]+\\.)?tiktok\\.com/\\S+",
                    message = "Pega la dirección completa: https://www.tiktok.com/@…") String tiktokUrl,
            @NotNull Integer version) {

        SiteSettings.Values values() {
            return new SiteSettings.Values(siteName.strip(), clean(whatsapp), clean(email), clean(city),
                    clean(address), clean(openingHours), clean(about), clean(facebookUrl), clean(instagramUrl),
                    clean(tiktokUrl));
        }

        private static String clean(String value) {
            return value == null || value.isBlank() ? null : value.strip();
        }
    }

    record TextItem(@NotBlank @Size(max = 120) String title, @NotBlank @Size(max = 600) String text) {
    }

    record UpdateTextsRequest(
            @NotBlank @Size(max = 80) String heroTitle,
            @NotBlank @Size(max = 300) String heroText,
            @NotBlank @Size(max = 300) String buyIntro,
            @NotNull @Size(min = 1, max = 8, message = "Escribe entre 1 y 8 pasos.")
            List<@NotNull @Valid TextItem> steps,
            @NotNull @Size(max = 30, message = "Escribe hasta 30 preguntas.")
            List<@NotNull @Valid TextItem> questions,
            @NotNull Integer version) {

        StoreTexts.Values values() {
            return new StoreTexts.Values(heroTitle.strip(), heroText.strip(), buyIntro.strip(), clean(steps),
                    clean(questions));
        }

        private static List<StoreTexts.Item> clean(List<TextItem> items) {
            return items.stream().map(i -> new StoreTexts.Item(i.title().strip(), i.text().strip())).toList();
        }
    }

    record UpdatePageRequest(@NotBlank @Size(max = 120) String title, @NotBlank @Size(max = 20_000) String body,
            @NotNull Boolean published, @NotNull Integer version) {
    }

    private final ContentService content;

    private final HomeService home;

    ContentAdminController(ContentService content, HomeService home) {
        this.home = home;
        this.content = content;
    }

    @GetMapping("/settings/home")
    @PreAuthorize("hasAuthority('settings.read')")
    @Operation(summary = "Diseño de la página de inicio")
    HomeService.HomeView home() {
        return home.home();
    }

    @PutMapping("/settings/home")
    @PreAuthorize("hasAuthority('settings.update')")
    @Operation(summary = "Guardar el aspecto y las secciones de inicio")
    HomeService.HomeView updateHome(@Valid @RequestBody HomeService.UpdateHomeRequest body) {
        return home.update(body);
    }

    @GetMapping("/settings")
    @PreAuthorize("hasAuthority('settings.read')")
    @Operation(summary = "Ajustes del sitio")
    SettingsView settings() {
        return content.settings();
    }

    @PutMapping("/settings")
    @PreAuthorize("hasAuthority('settings.update')")
    @Operation(summary = "Cambiar el nombre, el contacto y las redes del sitio")
    SettingsView updateSettings(@Valid @RequestBody UpdateSettingsRequest body) {
        return content.updateSettings(body.values(), body.version());
    }

    @GetMapping("/settings/texts")
    @PreAuthorize("hasAuthority('settings.read')")
    @Operation(summary = "Textos de la portada y de «Cómo comprar»")
    TextsView texts() {
        return content.texts();
    }

    @PutMapping("/settings/texts")
    @PreAuthorize("hasAuthority('settings.update')")
    @Operation(summary = "Cambiar los textos de la portada y de «Cómo comprar»")
    TextsView updateTexts(@Valid @RequestBody UpdateTextsRequest body) {
        return content.updateTexts(body.values(), body.version());
    }

    @GetMapping("/pages")
    @PreAuthorize("hasAuthority('content.read')")
    @Operation(summary = "Páginas legales, también las que son borrador")
    List<PageView> pages() {
        return content.pages();
    }

    @PutMapping("/pages/{slug}")
    @PreAuthorize("hasAuthority('content.update')")
    @Operation(summary = "Editar, publicar o retirar una página legal")
    PageView updatePage(@PathVariable String slug, @Valid @RequestBody UpdatePageRequest body) {
        return content.updatePage(slug, body.title(), body.body(), body.published(), body.version());
    }
}
