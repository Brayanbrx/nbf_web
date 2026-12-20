package bo.saludplena.catalog;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.util.UUID;

/** Foto de un producto. La primera de la lista es la principal. */
@Embeddable
record ProductImage(@Column(name = "asset_id") UUID imageId, @Column(name = "alt_text") String alt) {
}
