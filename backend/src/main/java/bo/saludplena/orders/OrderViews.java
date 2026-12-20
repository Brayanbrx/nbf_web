package bo.saludplena.orders;

import bo.saludplena.catalog.Availability;
import bo.saludplena.media.MediaImage;
import bo.saludplena.orders.OrderLogRepository.Event;
import bo.saludplena.orders.QuoteRepository.SellerQuote;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/** Respuestas de la API de pedidos. Los importes van como texto decimal, en bolivianos. */
final class OrderViews {

    static final String CURRENCY = "BOB";
    private static final Locale BOLIVIA = Locale.forLanguageTag("es-BO");

    record Brand(String name, String slug) {
    }

    enum Type {
        PRODUCT,
        BUNDLE
    }

    /** @param quantity unidades en cada combo */
    record Part(String name, String brandName, String sku, String netContent, int quantity) {

        static List<Part> of(List<ItemComponent> components) {
            return components.stream().map(c -> new Part(c.productName(), c.brandName(), c.sku(), c.netContent(),
                    c.quantity())).toList();
        }
    }

    /**
     * @param requested  lo que envió el navegador
     * @param product    la dirección vigente, también la de un combo: difiere de {@code requested} si cambió
     * @param brand      {@code null} en un combo
     * @param components lo que lleva el combo; vacío en un producto
     */
    record QuoteLine(Type type, String requested, String product, String name, Brand brand, String netContent,
            MediaImage image, String imageAlt, Availability availability, int quantity, String unitPrice,
            String lineTotal, List<Part> components) {

        static QuoteLine of(OrderLine line, Offer o) {
            return new QuoteLine(o.isBundle() ? Type.BUNDLE : Type.PRODUCT, line.slug(), o.slug(), o.name(),
                    o.isBundle() ? null : new Brand(o.product().brandName(), o.product().brandSlug()),
                    o.isBundle() ? null : o.product().netContent(), o.image(), o.imageAlt(), o.availability(),
                    line.quantity(), text(o.price()), text(o.total(line.quantity())), Part.of(o.components()));
        }
    }

    /**
     * @param missing        productos que ya no están en la tienda
     * @param missingBundles combos que ya no están en la tienda
     * @param subtotal       suma de lo que se puede pedir; lo agotado no cuenta
     */
    record Quote(List<QuoteLine> lines, List<String> missing, List<String> missingBundles, String subtotal,
            String currency) {
    }

    /** El token solo se entrega aquí, una vez (o al repetir el mismo envío). */
    record Registered(String reference, String token) {
    }

    /**
     * @param brandName  {@code null} en un combo
     * @param components lo que llevaba el combo al pedirlo; vacío en un producto
     */
    record Item(String name, String brandName, String sku, String netContent, Availability availability,
            int quantity, String unitPrice, String lineTotal, List<Part> components) {
    }

    /** @param contents lo que llevaba cada combo del pedido, por su ID */
    static List<Item> items(List<OrderItem> items, Map<UUID, List<ItemComponent>> contents) {
        return items.stream().map(i -> new Item(i.productName(), i.brandName(), i.sku(), i.netContent(),
                i.availability(), i.quantity(), text(i.unitPrice()), text(i.lineTotal()),
                Part.of(contents.getOrDefault(i.offerId(), List.of())))).toList();
    }

    /**
     * Cotización vigente del vendedor.
     *
     * @param changes diferencias con lo que se pidió, en palabras
     */
    record Proposed(int revision, String message, List<String> changes) {
    }

    /** @param note dato del envío; los demás motivos son internos */
    record Step(OrderStatus status, Instant createdAt, String note) {

        static Step of(Event e) {
            return new Step(e.status(), e.createdAt(), e.status() == OrderStatus.SHIPPED ? e.reason() : null);
        }
    }

    /**
     * @param expiresAt plazo de la etapa actual: confirmar, aceptar o pagar
     * @param items     las de la cotización vigente; si no hay, las que se pidieron
     */
    record Detail(String reference, OrderStatus status, Instant createdAt, Instant expiresAt, String city,
            String contactName, String contactPhone, String note, Order.Delivery delivery, List<Item> items,
            String subtotal, String shippingAmount, String total, String currency, Proposed quote,
            List<Step> history) {

        static Detail of(Order o, List<Item> items, Proposed quote, List<Step> history) {
            Order.Contact contact = o.contact();
            return new Detail(o.reference(), o.status(), o.createdAt(), o.expiresAt(), contact.city(),
                    contact.name(), contact.phone(), contact.note(), o.delivery(),
                    items, text(o.subtotal()), text(o.shippingAmount()),
                    text(o.total()), CURRENCY, quote, history);
        }
    }

    /** Con el enlace privado se sabe además hasta cuándo sirve. */
    record PrivateDetail(Detail order, Instant accessExpiresAt) {
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "CustomerOrderSummary")
    record Summary(UUID id, String reference, OrderStatus status, Instant createdAt, int products, String subtotal,
            String total, String currency) {

        static Summary of(OrderRepository.Summary s) {
            return new Summary(s.id(), s.reference(), s.status(), s.createdAt(), s.products(), text(s.subtotal()),
                    text(s.total()), CURRENCY);
        }
    }

    /**
     * @param product        {@code null} si ya no está en la tienda; entonces tampoco tiene precio ni disponibilidad
     * @param contentChanged el combo ahora lleva otros productos u otras cantidades
     */
    record ReorderLine(Type type, String product, String name, int quantity, String previousPrice, String unitPrice,
            Availability availability, boolean contentChanged) {

        static ReorderLine of(OrderItem item, Offer today, List<ItemComponent> sold) {
            Type type = item.isBundle() ? Type.BUNDLE : Type.PRODUCT;
            return today == null
                    ? new ReorderLine(type, null, item.productName(), item.quantity(), text(item.unitPrice()), null,
                            null, false)
                    : new ReorderLine(type, today.slug(), today.name(), item.quantity(), text(item.unitPrice()),
                            text(today.price()), today.availability(), !today.hasSameContent(sold));
        }
    }

    /**
     * Línea que pidió el cliente, con lo que el vendedor necesita para confirmarla.
     *
     * @param productId      {@code null} en un combo
     * @param bundleId       {@code null} en un producto
     * @param currentPrice   {@code null} si ya no está en la tienda o si el combo cambió
     * @param contentChanged el combo ahora lleva otros productos: su precio de hoy no sirve para este pedido
     */
    record Requested(UUID productId, UUID bundleId, String name, String brandName, String sku, String netContent, int quantity,
            String unitPrice, String currentPrice, Availability currentAvailability, List<Part> components,
            boolean contentChanged) {

        static Requested of(OrderItem i, Offer today, List<ItemComponent> sold) {
            boolean changed = today != null && !today.hasSameContent(sold);
            boolean same = today != null && !changed;
            return new Requested(i.productId(), i.bundleId(), i.productName(), i.brandName(), i.sku(), i.netContent(),
                    i.quantity(), text(i.unitPrice()), same ? text(today.price()) : null,
                    same ? today.availability() : null, Part.of(sold), changed);
        }
    }

    record Revision(int revision, List<Item> items, String subtotal, String shippingAmount, String total,
            String message, Instant expiresAt, String createdBy, Instant createdAt, Instant acceptedAt,
            Instant replacedAt) {

        static Revision of(SellerQuote q, Map<UUID, List<ItemComponent>> contents) {
            return new Revision(q.revision(), OrderViews.items(q.items(), contents), text(q.subtotal()),
                    text(q.shipping()), text(q.total()), q.message(), q.expiresAt(), q.createdBy(), q.createdAt(),
                    q.acceptedAt(), q.replacedAt());
        }
    }

    record Movement(PaymentRepository.Kind kind, PaymentRepository.Method method, String amount, String bankReference, String note,
            String recordedBy, Instant recordedAt) {

        static Movement of(PaymentRepository.Movement m) {
            return new Movement(m.kind(), m.method(), text(m.amount()), m.bankReference(), m.note(), m.recordedBy(),
                    m.recordedAt());
        }
    }

    /**
     * Lo que ve el vendedor.
     *
     * @param linkExpiresAt {@code null} si el enlace se revocó
     * @param payments      {@code null} sin el permiso {@code payments.read}
     * @param qrReady       ya hay un QR de cobro; sin él no se puede cotizar
     */
    record AdminDetail(UUID id, int version, Detail order, boolean withAccount, Instant linkExpiresAt,
            List<Requested> requested, List<Revision> quotes, List<Movement> payments, List<Event> history,
            boolean qrReady) {
    }

    private OrderViews() {
    }

    /** Importe para leer: «1.234,50». */
    static String local(BigDecimal amount) {
        return String.format(BOLIVIA, "%,.2f", amount);
    }

    static String text(BigDecimal amount) {
        return amount == null ? null : amount.toPlainString();
    }
}
