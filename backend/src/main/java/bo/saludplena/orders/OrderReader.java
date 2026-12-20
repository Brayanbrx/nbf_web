package bo.saludplena.orders;

import bo.saludplena.orders.OrderLogRepository.Event;
import bo.saludplena.orders.OrderViews.AdminDetail;
import bo.saludplena.orders.OrderViews.Detail;
import bo.saludplena.orders.QuoteRepository.SellerQuote;
import bo.saludplena.security.CurrentPrincipal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Arma lo que ve cada quien de un pedido: el cliente, igual con enlace que con cuenta, y el vendedor. */
@Component
class OrderReader {

    private final QuoteRepository quotes;
    private final PaymentRepository payments;
    private final OrderLogRepository logs;
    private final OfferCatalog offers;
    private final ComponentRepository components;
    private final OrderSettingsService settings;

    OrderReader(QuoteRepository quotes, PaymentRepository payments, OrderLogRepository logs,
            OfferCatalog offers, ComponentRepository components, OrderSettingsService settings) {
        this.quotes = quotes;
        this.payments = payments;
        this.logs = logs;
        this.offers = offers;
        this.components = components;
        this.settings = settings;
    }

    Detail forCustomer(Order order) {
        return detail(order, quotes.findCurrent(order.id()), logs.findHistory(order.id()),
                components.find(order.id(), order.items()));
    }

    AdminDetail forSeller(Order order) {
        List<SellerQuote> all = quotes.findAll(order.id());
        List<Event> history = logs.findHistory(order.id());
        Map<UUID, Offer> today = offers.today(order.items());
        Map<UUID, List<ItemComponent>> contents = components.find(order.id(), order.items());
        boolean seesPayments = CurrentPrincipal.permissions().contains("payments.read");
        return new AdminDetail(order.id(), order.version(),
                detail(order, all.stream().filter(q -> q.replacedAt() == null).findFirst(), history, contents),
                order.customerId() != null, order.hasLink() ? order.accessExpiresAt() : null,
                order.items().stream().map(item -> OrderViews.Requested.of(item, today.get(item.offerId()),
                        contents.getOrDefault(item.offerId(), List.of()))).toList(),
                all.stream().map(quote -> OrderViews.Revision.of(quote, contents)).toList(),
                seesPayments ? payments.findAll(order.id()).stream().map(OrderViews.Movement::of).toList() : null,
                history, settings.current().qrAssetId() != null);
    }

    private static Detail detail(Order order, Optional<SellerQuote> quote, List<Event> history,
            Map<UUID, List<ItemComponent>> contents) {
        return Detail.of(order, OrderViews.items(quote.map(SellerQuote::items).orElse(order.items()), contents),
                quote.map(q -> new OrderViews.Proposed(q.revision(), q.message(), changes(order.items(), q.items())))
                        .orElse(null),
                history.stream().map(OrderViews.Step::of).toList());
    }

    /** En qué se diferencia la cotización de lo que se pidió, en palabras. */
    private static List<String> changes(List<OrderItem> requested, List<OrderItem> quoted) {
        Map<UUID, OrderItem> byOffer = new HashMap<>();
        quoted.forEach(item -> byOffer.put(item.offerId(), item));
        List<String> changes = new ArrayList<>();
        for (OrderItem before : requested) {
            OrderItem now = byOffer.get(before.offerId());
            if (now == null) {
                changes.add("«%s» no está disponible.".formatted(before.productName()));
                continue;
            }
            if (now.quantity() != before.quantity()) {
                changes.add("«%s»: %d en lugar de %d.".formatted(before.productName(), now.quantity(),
                        before.quantity()));
            }
            if (now.unitPrice().compareTo(before.unitPrice()) != 0) {
                changes.add("«%s» cuesta Bs %s (antes, Bs %s).".formatted(before.productName(),
                        OrderViews.local(now.unitPrice()), OrderViews.local(before.unitPrice())));
            }
        }
        return changes;
    }
}
