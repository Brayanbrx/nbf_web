package bo.saludplena.bundles;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.util.UUID;

/** Cuántas unidades de un producto lleva cada combo. */
@Embeddable
record BundleItem(@Column(name = "product_id") UUID productId, int quantity) {
}
