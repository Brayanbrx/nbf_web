package bo.saludplena.orders;

import bo.saludplena.bundles.BundleDirectory;
import bo.saludplena.catalog.ProductDirectory;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Busca a la vez productos y combos que se ven en la tienda. */
@Component
class OfferCatalog {

    private final ProductDirectory products;
    private final BundleDirectory bundles;

    OfferCatalog(ProductDirectory products, BundleDirectory bundles) {
        this.products = products;
        this.bundles = bundles;
    }

    /** Lo que no se ve en la tienda no aparece. */
    Map<OrderLine, Offer> find(List<OrderLine> lines) {
        var foundProducts = products.findBySlugs(
                lines.stream().filter(line -> !line.isBundle()).map(OrderLine::slug).distinct().toList());
        var foundBundles = bundles.findBySlugs(
                lines.stream().filter(OrderLine::isBundle).map(OrderLine::slug).distinct().toList());
        Map<OrderLine, Offer> result = new HashMap<>();
        for (OrderLine line : lines) {
            if (line.isBundle() && foundBundles.containsKey(line.slug())) {
                result.put(line, Offer.of(foundBundles.get(line.slug())));
            } else if (!line.isBundle() && foundProducts.containsKey(line.slug())) {
                result.put(line, Offer.of(foundProducts.get(line.slug())));
            }
        }
        return result;
    }

    /** Lo mismo que se pidió, como está hoy. Por {@link OrderItem#offerId()}. */
    Map<UUID, Offer> today(Collection<OrderItem> items) {
        Map<UUID, Offer> result = new HashMap<>();
        products.findByIds(items.stream().filter(item -> !item.isBundle()).map(OrderItem::offerId).toList())
                .forEach((id, product) -> result.put(id, Offer.of(product)));
        bundles.findByIds(items.stream().filter(OrderItem::isBundle).map(OrderItem::offerId).toList())
                .forEach((id, bundle) -> result.put(id, Offer.of(bundle)));
        return result;
    }
}
