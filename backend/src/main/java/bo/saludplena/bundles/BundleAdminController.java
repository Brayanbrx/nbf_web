package bo.saludplena.bundles;

import bo.saludplena.catalog.PublicationStatus;
import bo.saludplena.shared.slug.Slug;
import bo.saludplena.shared.web.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/bundles")
@Tag(name = "Combos")
class BundleAdminController {

    private static final String PRICE_MESSAGE = "Escribe un precio mayor que 0, con 2 decimales como máximo.";
    private static final String QUANTITY_MESSAGE = "Escribe una cantidad entera, de 1 a 99.";

    record CreateBundleRequest(@NotBlank @Size(max = 120) String name, @Slug String slug,
            @NotBlank @Size(max = 60) String sku) {
    }

    record BundleItemRequest(@NotNull UUID productId,
            @Min(value = 1, message = QUANTITY_MESSAGE) @Max(value = 99, message = QUANTITY_MESSAGE) int quantity) {
    }

    record BundleImageRequest(@NotNull UUID imageId, @Size(max = 200) String alt) {
    }

    record UpdateBundleRequest(
            @NotBlank @Size(max = 120) String name,
            @Slug String slug,
            @NotBlank @Size(max = 60) String sku,
            @Size(max = 4000) String description,
            @NotNull @Size(max = 20, message = "Un combo lleva 20 productos distintos como máximo.")
            List<@NotNull @Valid BundleItemRequest> items,
            @NotNull @Size(max = 10, message = "Sube 10 fotos como máximo.")
            List<@NotNull @Valid BundleImageRequest> images,
            @NotNull Integer version) {

        Bundle.Content toContent() {
            return new Bundle.Content(name, slug, sku, description,
                    items.stream().map(i -> new BundleItem(i.productId(), i.quantity())).toList(),
                    images.stream().map(i -> new BundleImage(i.imageId(), i.alt())).toList());
        }
    }

    record BundlePriceRequest(
            @NotNull PricingMode pricingMode,
            @Digits(integer = 7, fraction = 2, message = PRICE_MESSAGE)
            @DecimalMin(value = "0.01", message = PRICE_MESSAGE) BigDecimal fixedPrice,
            @NotNull Integer version) {
    }

    record BundleVersionRequest(@NotNull Integer version) {
    }

    private final BundleService bundles;

    BundleAdminController(BundleService bundles) {
        this.bundles = bundles;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('bundles.read')")
    @Operation(summary = "Buscar combos por nombre o código")
    PageResponse<BundleService.Summary> list(
            @RequestParam(defaultValue = "") @Size(max = 100) String q,
            @RequestParam(required = false) PublicationStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = PageResponse.DEFAULT_SIZE) int size) {
        return bundles.page(q, status, page, size);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('bundles.read')")
    @Operation(summary = "Consultar un combo")
    BundleService.Detail get(@PathVariable UUID id) {
        return bundles.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('bundles.create')")
    @Operation(summary = "Crear un combo en borrador; cuesta la suma de sus productos hasta que se fije otro precio")
    BundleService.Detail create(@Valid @RequestBody CreateBundleRequest body) {
        return bundles.create(body.name(), body.slug(), body.sku());
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('bundles.update')")
    @Operation(summary = "Editar datos, productos y fotos; los pedidos ya registrados no cambian")
    BundleService.Detail update(@PathVariable UUID id, @Valid @RequestBody UpdateBundleRequest body) {
        return bundles.update(id, body.toContent(), body.version());
    }

    @PatchMapping("/{id}/price")
    @PreAuthorize("hasAuthority('bundles.price.update')")
    @Operation(summary = "Cobrar la suma de los productos o un precio fijo en bolivianos")
    BundleService.Detail changePrice(@PathVariable UUID id, @Valid @RequestBody BundlePriceRequest body) {
        return bundles.changePrice(id, body.pricingMode(), body.fixedPrice(), body.version());
    }

    @PostMapping("/{id}/publish")
    @PreAuthorize("hasAuthority('bundles.publish')")
    @Operation(summary = "Publicar: exige una foto y que todos sus productos se vean en la tienda")
    BundleService.Detail publish(@PathVariable UUID id, @Valid @RequestBody BundleVersionRequest body) {
        return bundles.publish(id, body.version());
    }

    @PostMapping("/{id}/unpublish")
    @PreAuthorize("hasAuthority('bundles.publish')")
    @Operation(summary = "Retirar de la tienda y volver a borrador")
    BundleService.Detail unpublish(@PathVariable UUID id, @Valid @RequestBody BundleVersionRequest body) {
        return bundles.unpublish(id, body.version());
    }

    @PostMapping("/{id}/archive")
    @PreAuthorize("hasAuthority('bundles.archive')")
    @Operation(summary = "Archivar: deja de verse y conserva sus datos")
    BundleService.Detail archive(@PathVariable UUID id, @Valid @RequestBody BundleVersionRequest body) {
        return bundles.archive(id, body.version());
    }

    @PostMapping("/{id}/restore")
    @PreAuthorize("hasAuthority('bundles.archive')")
    @Operation(summary = "Recuperar un combo archivado como borrador")
    BundleService.Detail restore(@PathVariable UUID id, @Valid @RequestBody BundleVersionRequest body) {
        return bundles.restore(id, body.version());
    }
}
