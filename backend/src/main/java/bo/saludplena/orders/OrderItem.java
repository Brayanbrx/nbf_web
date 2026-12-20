package bo.saludplena.orders;

import bo.saludplena.catalog.Availability;
import bo.saludplena.catalog.ProductDirectory.ProductInfo;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.math.BigDecimal;
import java.util.UUID;

/**
 * Línea del pedido: copia del producto o del combo y de su precio en el momento de pedirlo. Lleva {@code productId} o
 * {@code bundleId}, nunca los dos. Un combo no tiene marca: la lleva cada {@link ItemComponent}.
 */
@Embeddable
record OrderItem(
        @Column(name = "product_id") UUID productId,
        @Column(name = "brand_id") UUID brandId,
        String sku,
        @Column(name = "product_name") String productName,
        @Column(name = "brand_name") String brandName,
        @Column(name = "net_content") String netContent,
        @Enumerated(EnumType.STRING) Availability availability,
        int quantity,
        @Column(name = "unit_price") BigDecimal unitPrice,
        @Column(name = "line_total") BigDecimal lineTotal,
        @Column(name = "bundle_id") UUID bundleId) {

    boolean isBundle() {
        return bundleId != null;
    }

    /** Del producto o del combo. Los ID no se repiten entre unos y otros. */
    UUID offerId() {
        return isBundle() ? bundleId : productId;
    }

    /** La misma línea con lo que el vendedor puede entregar. */
    OrderItem with(int newQuantity, BigDecimal newUnitPrice) {
        return new OrderItem(productId, brandId, sku, productName, brandName, netContent, availability, newQuantity,
                newUnitPrice, newUnitPrice.multiply(BigDecimal.valueOf(newQuantity)), bundleId);
    }

    static OrderItem of(Offer offer, int quantity) {
        if (offer.isBundle()) {
            return new OrderItem(null, null, offer.sku(), offer.name(), null, null, offer.availability(), quantity,
                    offer.price(), offer.total(quantity), offer.id());
        }
        ProductInfo product = offer.product();
        return new OrderItem(product.id(), product.brandId(), product.sku(), product.name(), product.brandName(),
                product.netContent(), product.availability(), quantity, offer.price(), offer.total(quantity), null);
    }
}
