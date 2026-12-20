package bo.saludplena.orders;

import bo.saludplena.bundles.BundleDirectory.Component;
import bo.saludplena.catalog.ProductDirectory.ProductInfo;
import java.util.UUID;

/**
 * Copia de un producto que iba en un combo.
 *
 * @param quantity unidades en cada combo
 */
record ItemComponent(UUID productId, UUID brandId, String sku, String productName, String brandName,
        String netContent, int quantity) {

    static ItemComponent of(Component component) {
        ProductInfo p = component.product();
        return new ItemComponent(p.id(), p.brandId(), p.sku(), p.name(), p.brandName(), p.netContent(),
                component.quantity());
    }
}
