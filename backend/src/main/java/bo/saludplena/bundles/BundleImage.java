package bo.saludplena.bundles;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.util.UUID;

/** Foto de un combo. La primera de la lista es la principal. */
@Embeddable
record BundleImage(@Column(name = "asset_id") UUID imageId, @Column(name = "alt_text") String alt) {
}
