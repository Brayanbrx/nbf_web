package bo.saludplena.catalog;

import bo.saludplena.shared.slug.Slug;
import bo.saludplena.shared.web.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Null;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.Set;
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
@RequestMapping("/api/v1/admin")
@Tag(name = "Productos")
class ProductAdminController {

    private static final String PRICE_MESSAGE = "Escribe un precio mayor que 0, con 2 decimales como máximo.";
    private static final String NO_PRICE = "El precio en bolivianos lo calcula el sistema. Envía basePrice.";

    record CreateProductRequest(
            @NotNull UUID brandId,
            @NotBlank @Size(max = 120) String name,
            @Slug String slug,
            @NotBlank @Size(max = 60) String sku,
            @Digits(integer = 7, fraction = 2, message = PRICE_MESSAGE)
            @DecimalMin(value = "0.01", message = PRICE_MESSAGE) BigDecimal basePrice,
            @Null(message = NO_PRICE) String price) {
    }

    record ImageRequest(@NotNull UUID imageId, @Size(max = 200) String alt) {
    }

    record UpdateProductRequest(
            @NotBlank @Size(max = 120) String name,
            @Slug String slug,
            @NotBlank @Size(max = 60) String sku,
            UUID categoryId,
            @NotNull Presentation presentation,
            @NotNull Availability availability,
            @Size(max = 80) String netContent,
            @Size(max = 4000) String description,
            @Size(max = 4000) String ingredients,
            @Size(max = 2000) String directions,
            @Size(max = 2000) String warnings,
            @Size(max = 1000) String allergens,
            @NotNull @Size(max = 20) Set<@NotNull UUID> goalIds,
            @NotNull @Size(max = 10, message = "Sube 10 fotos como máximo.") List<@NotNull @Valid ImageRequest> images,
            @Null(message = NO_PRICE) String price,
            @NotNull Integer version) {

        ProductContent toContent() {
            return new ProductContent(name, slug, sku, categoryId, presentation, availability, netContent,
                    description, ingredients, directions, warnings, allergens, goalIds,
                    images.stream().map(i -> new ProductImage(i.imageId(), i.alt())).toList());
        }
    }

    record ItemRequest(@NotBlank @Size(max = 200) String question, @NotBlank @Size(max = 2000) String answer) {
    }

    record SectionRequest(
            @NotNull ProductSection.Type type,
            @Size(max = 120) String title,
            @Size(max = 4000) String body,
            @Size(max = 40) String buttonLabel,
            UUID desktopImageId,
            @Size(max = 200) String imageAlt,
            Boolean imageRight,
            @Size(max = 30) List<@NotNull @Valid ItemRequest> items,
            @Size(max = 300) String videoUrl,
            ProductSection.Background background,
            @NotNull Boolean enabled) {

        ProductSection toSection() {
            return new ProductSection(type, title, body, buttonLabel, desktopImageId, imageAlt,
                    Boolean.TRUE.equals(imageRight), items == null ? List.of()
                            : items.stream().map(i -> new ProductSection.Item(i.question(), i.answer())).toList(),
                    videoUrl, background, enabled);
        }
    }

    record UpdatePageRequest(
            @Size(max = 200) String summary,
            @NotNull @Size(max = 15) List<@NotNull @Valid SectionRequest> sections,
            @NotNull Integer version) {
    }

    record ChangePriceRequest(
            @NotNull @Digits(integer = 7, fraction = 2, message = PRICE_MESSAGE)
            @DecimalMin(value = "0.01", message = PRICE_MESSAGE) BigDecimal basePrice,
            @Null(message = NO_PRICE) String price,
            @NotNull Integer version) {
    }

    record ProductVersionRequest(@NotNull Integer version) {
    }

    record FeaturedRequest(
            @NotNull @Size(max = 12, message = "Elige 12 productos como máximo.") List<@NotNull UUID> productIds) {
    }

    private final ProductService products;

    ProductAdminController(ProductService products) {
        this.products = products;
    }

    @GetMapping("/products")
    @PreAuthorize("hasAuthority('products.read')")
    @Operation(summary = "Buscar productos por nombre, código, marca o categoría")
    PageResponse<ProductViews.Summary> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) UUID brandId,
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false) PublicationStatus status,
            @RequestParam(required = false) Availability availability,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = PageResponse.DEFAULT_SIZE) int size) {
        return products.page(q, brandId, categoryId, status, availability, page, size);
    }

    @GetMapping("/products/options")
    @PreAuthorize("hasAuthority('products.read')")
    @Operation(summary = "Marcas, categorías y objetivos que se pueden elegir")
    ProductService.Options options() {
        return products.options();
    }

    @GetMapping("/products/{id}")
    @PreAuthorize("hasAuthority('products.read')")
    @Operation(summary = "Consultar un producto")
    ProductViews.Detail get(@PathVariable UUID id) {
        return products.get(id);
    }

    @PostMapping("/products")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('products.create')")
    @Operation(summary = "Crear un producto en borrador; con precio exige además products.price.update")
    ProductViews.Detail create(@Valid @RequestBody CreateProductRequest body) {
        return products.create(body.brandId(), body.name(), body.slug(), body.sku(), body.basePrice());
    }

    @PutMapping("/products/{id}")
    @PreAuthorize("hasAuthority('products.update')")
    @Operation(summary = "Editar datos, disponibilidad, objetivos y fotos; la primera foto es la principal")
    ProductViews.Detail update(@PathVariable UUID id, @Valid @RequestBody UpdateProductRequest body) {
        return products.update(id, body.toContent(), body.version());
    }

    @PutMapping("/products/{id}/page")
    @PreAuthorize("hasAuthority('products.update')")
    @Operation(summary = "Reemplazar la frase destacada y las secciones de la ficha; las preguntas van al final")
    ProductViews.Detail updatePage(@PathVariable UUID id, @Valid @RequestBody UpdatePageRequest body) {
        return products.updatePage(id, body.summary(),
                body.sections().stream().map(SectionRequest::toSection).toList(), body.version());
    }

    @PatchMapping("/products/{id}/price")
    @PreAuthorize("hasAuthority('products.price.update')")
    @Operation(summary = "Cambiar el precio base, en la moneda de la marca")
    ProductViews.Detail changePrice(@PathVariable UUID id, @Valid @RequestBody ChangePriceRequest body) {
        return products.changePrice(id, body.basePrice(), body.version());
    }

    @PostMapping("/products/{id}/publish")
    @PreAuthorize("hasAuthority('products.publish')")
    @Operation(summary = "Publicar: exige categoría activa, precio y foto")
    ProductViews.Detail publish(@PathVariable UUID id, @Valid @RequestBody ProductVersionRequest body) {
        return products.publish(id, body.version());
    }

    @PostMapping("/products/{id}/unpublish")
    @PreAuthorize("hasAuthority('products.publish')")
    @Operation(summary = "Retirar de la tienda y volver a borrador")
    ProductViews.Detail unpublish(@PathVariable UUID id, @Valid @RequestBody ProductVersionRequest body) {
        return products.unpublish(id, body.version());
    }

    @PostMapping("/products/{id}/archive")
    @PreAuthorize("hasAuthority('products.archive')")
    @Operation(summary = "Archivar: deja de verse y conserva sus datos")
    ProductViews.Detail archive(@PathVariable UUID id, @Valid @RequestBody ProductVersionRequest body) {
        return products.archive(id, body.version());
    }

    @PostMapping("/products/{id}/restore")
    @PreAuthorize("hasAuthority('products.archive')")
    @Operation(summary = "Recuperar un producto archivado como borrador")
    ProductViews.Detail restore(@PathVariable UUID id, @Valid @RequestBody ProductVersionRequest body) {
        return products.restore(id, body.version());
    }

    @GetMapping("/brands/{id}/featured-products")
    @PreAuthorize("hasAuthority('brands.read')")
    @Operation(summary = "Productos destacados de una marca, en orden")
    List<ProductViews.Summary> featured(@PathVariable UUID id) {
        return products.featured(id);
    }

    @PutMapping("/brands/{id}/featured-products")
    @PreAuthorize("hasAuthority('brands.update')")
    @Operation(summary = "Elegir y ordenar los destacados de una marca")
    List<ProductViews.Summary> updateFeatured(@PathVariable UUID id, @Valid @RequestBody FeaturedRequest body) {
        return products.updateFeatured(id, body.productIds());
    }
}
