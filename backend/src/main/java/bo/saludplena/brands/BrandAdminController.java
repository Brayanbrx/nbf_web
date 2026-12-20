package bo.saludplena.brands;

import bo.saludplena.brands.BrandSection.Faq;
import bo.saludplena.brands.ExchangeRateRepository.RateChange;
import bo.saludplena.shared.slug.Slug;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/brands")
@Tag(name = "Marcas")
class BrandAdminController {

    private static final String COLOR = "^#[0-9A-Fa-f]{6}$";
    private static final String COLOR_MESSAGE = "Escribe un color como #1A2B3C.";
    private static final String RATE_MESSAGE = "Escribe un número mayor que 0, con 4 decimales como máximo.";

    record CreateBrandRequest(
            @NotBlank @Size(max = 80) String name,
            @Slug String slug,
            @NotNull PriceCurrency priceCurrency,
            @Digits(integer = 4, fraction = 4, message = RATE_MESSAGE)
            @DecimalMin(value = "0.0001", message = RATE_MESSAGE) @DecimalMax("9999") BigDecimal exchangeRate) {
    }

    record UpdateBrandRequest(
            @NotBlank @Size(max = 80) String name,
            @Slug String slug,
            @Size(max = 160) String tagline,
            @Size(max = 2000) String description,
            UUID logoId,
            @NotNull Integer version) {
    }

    record ThemeRequest(
            @NotNull @Pattern(regexp = COLOR, message = COLOR_MESSAGE) String primaryColor,
            @NotNull @Pattern(regexp = COLOR, message = COLOR_MESSAGE) String secondaryColor,
            @NotNull @Pattern(regexp = COLOR, message = COLOR_MESSAGE) String accentColor,
            @NotNull @Pattern(regexp = COLOR, message = COLOR_MESSAGE) String backgroundColor,
            @NotNull @Pattern(regexp = COLOR, message = COLOR_MESSAGE) String textColor,
            @NotNull BrandTheme.Font font,
            @NotNull BrandTheme.Radius radius,
            UUID faviconId) {

        BrandTheme toTheme() {
            return new BrandTheme(lower(primaryColor), lower(secondaryColor), lower(accentColor),
                    lower(backgroundColor), lower(textColor), font, radius, faviconId);
        }

        private static String lower(String color) {
            return color.toLowerCase(Locale.ROOT);
        }
    }

    record UpdateThemeRequest(@NotNull @Valid ThemeRequest theme, @NotNull Integer version) {
    }

    record FaqRequest(@NotBlank @Size(max = 200) String question, @NotBlank @Size(max = 2000) String answer) {
    }

    record SectionRequest(
            @NotNull BrandSection.Type type,
            @Size(max = 120) String title,
            @Size(max = 4000) String body,
            @Size(max = 40) String buttonLabel,
            @Size(max = 200) String imageAlt,
            UUID desktopImageId,
            UUID mobileImageId,
            @Size(max = 30) List<@NotNull @Valid FaqRequest> items,
            @NotNull Boolean enabled,
            @Size(max = 300) String videoUrl,
            @Size(max = 80) String productSlug) {

        BrandSection toSection() {
            List<Faq> faqs = items == null ? List.of()
                    : items.stream().map(i -> new Faq(i.question(), i.answer())).toList();
            return new BrandSection(type, title, body, buttonLabel, imageAlt, desktopImageId, mobileImageId, faqs,
                    enabled, videoUrl, productSlug);
        }
    }

    record UpdateSectionsRequest(
            @NotNull @Size(max = 20) List<@NotNull @Valid SectionRequest> sections, @NotNull Integer version) {
    }

    record VersionRequest(@NotNull Integer version) {
    }

    record OrderRequest(@NotNull @Size(max = 500) List<@NotNull UUID> ids) {
    }

    record RatePreviewRequest(
            @NotNull @Digits(integer = 4, fraction = 4, message = RATE_MESSAGE)
            @DecimalMin(value = "0.0001", message = RATE_MESSAGE) BigDecimal exchangeRate) {
    }

    record ChangeRateRequest(
            @NotNull @Digits(integer = 4, fraction = 4, message = RATE_MESSAGE)
            @DecimalMin(value = "0.0001", message = RATE_MESSAGE) BigDecimal exchangeRate,
            @Size(max = 200) String reason,
            boolean confirmLargeChange,
            @NotNull Integer version) {
    }

    private final BrandService brands;

    BrandAdminController(BrandService brands) {
        this.brands = brands;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('brands.read')")
    @Operation(summary = "Listar todas las marcas en su orden de aparición")
    List<BrandViews.Summary> list() {
        return brands.list();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('brands.read')")
    @Operation(summary = "Consultar una marca con su tema y secciones")
    BrandViews.Detail get(@PathVariable UUID id) {
        return brands.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('brands.create')")
    @Operation(summary = "Crear una marca en borrador; en USD exige además brands.pricing.update")
    BrandViews.Detail create(@Valid @RequestBody CreateBrandRequest body) {
        return brands.create(body.name(), body.slug(), body.priceCurrency(), body.exchangeRate());
    }

    @PutMapping("/order")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('brands.update')")
    @Operation(summary = "Cambiar el orden de las marcas")
    void reorder(@Valid @RequestBody OrderRequest body) {
        brands.reorder(body.ids());
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('brands.update')")
    @Operation(summary = "Editar los datos de una marca")
    BrandViews.Detail update(@PathVariable UUID id, @Valid @RequestBody UpdateBrandRequest body) {
        return brands.update(id, body.name(), body.slug(), body.tagline(), body.description(), body.logoId(),
                body.version());
    }

    @PostMapping("/theme-check")
    @PreAuthorize("hasAuthority('brands.read')")
    @Operation(summary = "Revisar la legibilidad de un tema sin guardarlo")
    List<ThemeCheck> checkTheme(@Valid @RequestBody ThemeRequest body) {
        return ThemeCheck.of(body.toTheme());
    }

    @PutMapping("/{id}/theme")
    @PreAuthorize("hasAuthority('brands.update')")
    @Operation(summary = "Cambiar colores, tipografía, bordes y favicon")
    BrandViews.Detail updateTheme(@PathVariable UUID id, @Valid @RequestBody UpdateThemeRequest body) {
        return brands.updateTheme(id, body.theme().toTheme(), body.version());
    }

    @PutMapping("/{id}/sections")
    @PreAuthorize("hasAuthority('brands.update')")
    @Operation(summary = "Reemplazar las secciones de la landing, en orden")
    BrandViews.Detail updateSections(@PathVariable UUID id, @Valid @RequestBody UpdateSectionsRequest body) {
        return brands.updateSections(id, body.sections().stream().map(SectionRequest::toSection).toList(),
                body.version());
    }

    @PostMapping("/{id}/publish")
    @PreAuthorize("hasAuthority('brands.publish')")
    @Operation(summary = "Publicar: exige descripción y logo")
    BrandViews.Detail publish(@PathVariable UUID id, @Valid @RequestBody VersionRequest body) {
        return brands.publish(id, body.version());
    }

    @PostMapping("/{id}/unpublish")
    @PreAuthorize("hasAuthority('brands.publish')")
    @Operation(summary = "Retirar de la tienda y volver a borrador")
    BrandViews.Detail unpublish(@PathVariable UUID id, @Valid @RequestBody VersionRequest body) {
        return brands.unpublish(id, body.version());
    }

    @PostMapping("/{id}/archive")
    @PreAuthorize("hasAuthority('brands.archive')")
    @Operation(summary = "Archivar una marca que no está publicada")
    BrandViews.Detail archive(@PathVariable UUID id, @Valid @RequestBody VersionRequest body) {
        return brands.archive(id, body.version());
    }

    @PostMapping("/{id}/restore")
    @PreAuthorize("hasAuthority('brands.archive')")
    @Operation(summary = "Recuperar una marca archivada como borrador")
    BrandViews.Detail restore(@PathVariable UUID id, @Valid @RequestBody VersionRequest body) {
        return brands.restore(id, body.version());
    }

    @PostMapping("/{id}/exchange-rate/preview")
    @PreAuthorize("hasAuthority('brands.pricing.update')")
    @Operation(summary = "Calcular el efecto de otro tipo de cambio sin aplicarlo")
    BrandService.RatePreview previewRate(@PathVariable UUID id, @Valid @RequestBody RatePreviewRequest body) {
        return brands.previewRate(id, body.exchangeRate());
    }

    @PutMapping("/{id}/exchange-rate")
    @PreAuthorize("hasAuthority('brands.pricing.update')")
    @Operation(summary = "Cambiar el tipo de cambio; una variación mayor del 20 % exige confirmación")
    BrandViews.Detail changeRate(@PathVariable UUID id, @Valid @RequestBody ChangeRateRequest body) {
        return brands.changeRate(id, body.exchangeRate(), body.reason(), body.confirmLargeChange(), body.version());
    }

    @GetMapping("/{id}/exchange-rate/history")
    @PreAuthorize("hasAuthority('brands.read')")
    @Operation(summary = "Últimos cambios del tipo de cambio")
    List<RateChange> rateHistory(@PathVariable UUID id) {
        return brands.rateHistory(id);
    }
}
