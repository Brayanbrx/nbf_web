package bo.saludplena.catalog;

import bo.saludplena.catalog.CategoryService.CategoryView;
import bo.saludplena.shared.slug.Slug;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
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
@RequestMapping("/api/v1/admin/categories")
@Tag(name = "Categorías")
class CategoryController {

    record CreateCategoryRequest(@NotBlank @Size(max = 80) String name, @Slug String slug, UUID parentId) {
    }

    record UpdateCategoryRequest(@NotBlank @Size(max = 80) String name, @Slug String slug, UUID parentId,
            @NotNull Boolean active, @NotNull Integer version) {
    }

    record CategoryOrderRequest(UUID parentId, @NotNull @Size(max = 500) List<@NotNull UUID> ids) {
    }

    private final CategoryService categories;

    CategoryController(CategoryService categories) {
        this.categories = categories;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('categories.read')")
    @Operation(summary = "Listar todas las categorías; parentId indica la jerarquía")
    List<CategoryView> list() {
        return categories.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('categories.manage')")
    @Operation(summary = "Crear una categoría")
    CategoryView create(@Valid @RequestBody CreateCategoryRequest body) {
        return categories.create(body.name(), body.slug(), body.parentId());
    }

    @PutMapping("/order")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('categories.manage')")
    @Operation(summary = "Ordenar las categorías de un mismo nivel")
    void reorder(@Valid @RequestBody CategoryOrderRequest body) {
        categories.reorder(body.parentId(), body.ids());
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('categories.manage')")
    @Operation(summary = "Editar, mover, activar o desactivar una categoría")
    CategoryView update(@PathVariable UUID id, @Valid @RequestBody UpdateCategoryRequest body) {
        return categories.update(id, body.name(), body.slug(), body.parentId(), body.active(), body.version());
    }
}
