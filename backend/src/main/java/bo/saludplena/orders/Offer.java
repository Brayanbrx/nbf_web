package bo.saludplena.orders;

import bo.saludplena.bundles.BundleDirectory.BundleInfo;
import bo.saludplena.catalog.Availability;
import bo.saludplena.catalog.ProductDirectory.ProductInfo;
import bo.saludplena.media.MediaImage;
import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Lo que la tienda vende hoy: un producto o un combo. El resto del circuito de pedidos no los distingue.
 *
 * @param product    {@code null} en un combo
 * @param components vacío en un producto
 */
record Offer(UUID id, ProductInfo product, String slug, String sku, String name, BigDecimal price,
        Availability availability, MediaImage image, String imageAlt, List<ItemComponent> components) {

    static Offer of(ProductInfo p) {
        return new Offer(p.id(), p, p.slug(), p.sku(), p.name(), p.price(), p.availability(), p.image(),
                p.imageAlt(), List.of());
    }

    static Offer of(BundleInfo b) {
        return new Offer(b.id(), null, b.slug(), b.sku(), b.name(), b.price(), b.availability(),
                b.photos().isEmpty() ? null : b.photos().getFirst().image(),
                b.photos().isEmpty() ? b.name() : b.photos().getFirst().alt(),
                b.components().stream().map(ItemComponent::of).toList());
    }

    boolean isBundle() {
        return product == null;
    }

    boolean canBeOrdered() {
        return availability != Availability.OUT_OF_STOCK;
    }

    BigDecimal total(int quantity) {
        return price.multiply(BigDecimal.valueOf(quantity));
    }

    /** Un combo editado es otra cosa: su precio de hoy no sirve para lo que se pidió. Un producto siempre coincide. */
    boolean hasSameContent(Collection<ItemComponent> sold) {
        return quantities(components).equals(quantities(sold));
    }

    private static Map<UUID, Integer> quantities(Collection<ItemComponent> components) {
        return components.stream().collect(Collectors.toMap(ItemComponent::productId, ItemComponent::quantity));
    }
}
