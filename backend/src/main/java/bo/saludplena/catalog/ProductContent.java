package bo.saludplena.catalog;

import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Datos editables de un producto, sin precio ni estado: cada uno tiene su operación y su permiso. */
record ProductContent(
        String name,
        String slug,
        String sku,
        UUID categoryId,
        Presentation presentation,
        Availability availability,
        String netContent,
        String description,
        String ingredients,
        String directions,
        String warnings,
        String allergens,
        Set<UUID> goalIds,
        List<ProductImage> images) {
}
