package bo.saludplena.orders;

import bo.saludplena.audit.AuditService;
import bo.saludplena.media.MediaPurpose;
import bo.saludplena.media.MediaService;
import bo.saludplena.orders.OrderViews.AdminDetail;
import bo.saludplena.orders.PaymentRepository.Kind;
import bo.saludplena.orders.PaymentRepository.Method;
import bo.saludplena.orders.QuoteRepository.SellerQuote;
import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.security.PrincipalType;
import bo.saludplena.security.SecureTokens;
import bo.saludplena.shared.web.ApiException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Los pasos de un pedido después de registrado (ADR-0010). Cada operación bloquea el pedido, comprueba que el
 * paso exista en {@link OrderStatus} y deja el cambio, su historial y su auditoría en la misma transacción.
 */
@Service
class OrderFlowService {

    /** @param offerId producto o combo del pedido */
    record Line(UUID offerId, int quantity) {
    }

    /**
     * @param lines         cantidad que se puede entregar de cada producto pedido; 0 o ausente lo quita
     * @param currentPrices con los precios de hoy en lugar de los del pedido
     * @param reason        obligatorio si el cliente ya había aceptado otra cotización
     */
    record Proposal(List<Line> lines, boolean currentPrices, BigDecimal shipping, String message, String reason) {
    }

    record NewLink(String token, AdminDetail order) {
    }

    private final OrderRepository orders;
    private final QuoteRepository quotes;
    private final PaymentRepository payments;
    private final OrderLogRepository logs;
    private final OrderSettingsService settings;
    private final OrderReader reader;
    private final OfferCatalog offers;
    private final ComponentRepository components;
    private final MediaService media;
    private final AuditService audit;

    OrderFlowService(OrderRepository orders, QuoteRepository quotes, PaymentRepository payments,
            OrderLogRepository logs, OrderSettingsService settings, OrderReader reader, OfferCatalog offers,
            ComponentRepository components, MediaService media, AuditService audit) {
        this.orders = orders;
        this.quotes = quotes;
        this.payments = payments;
        this.logs = logs;
        this.settings = settings;
        this.reader = reader;
        this.offers = offers;
        this.components = components;
        this.media = media;
        this.audit = audit;
    }

    // --- Vendedor ---

    @Transactional
    public AdminDetail propose(UUID id, Proposal proposal, int version) {
        Order order = lock(id, version);
        OrderStatus from = order.status();
        if (from == OrderStatus.CONFIRMED && proposal.reason() == null) {
            throw ApiException.invalidField("reason", "Explica por qué cambia un total que el cliente ya aceptó.");
        }
        OrderSettings rules = settings.current();
        Instant expiresAt = rules.quoteDeadline();
        List<OrderItem> items = quotedItems(order, proposal);
        BigDecimal subtotal = items.stream().map(OrderItem::lineTotal).reduce(BigDecimal.ZERO, BigDecimal::add);
        order.propose(subtotal, proposal.shipping(), expiresAt);
        if (rules.qrAssetId() == null) {
            throw ApiException.conflict("QR_REQUIRED",
                    "Primero carga el QR de cobro en Ajustes. Cada cotización guarda el suyo.");
        }
        int revision = quotes.insert(id, items, subtotal, proposal.shipping(), proposal.message(), rules.qrAssetId(),
                expiresAt, seller());
        return done(order, from, proposal.reason(), "order.quoted",
                Map.of("revision", revision, "total", OrderViews.text(order.total())));
    }

    @Transactional
    public AdminDetail cancel(UUID id, String reason, int version) {
        return move(lock(id, version), OrderStatus.CANCELLED, reason, "order.cancelled");
    }

    /** Solo si ya pasó su plazo; antes, se cancela. Un pedido aceptado nunca vence solo. */
    @Transactional
    public AdminDetail expire(UUID id, int version) {
        Order order = lock(id, version);
        if (order.status().canBecome(OrderStatus.EXPIRED) && order.expiresAt().isAfter(Instant.now())) {
            throw ApiException.conflict("NOT_OVERDUE", "El plazo de este pedido todavía no termina.");
        }
        return move(order, OrderStatus.EXPIRED, "Venció sin pago", "order.expired");
    }

    /** @param note dato del envío que verá el cliente */
    @Transactional
    public AdminDetail ship(UUID id, String note, int version) {
        return move(lock(id, version), OrderStatus.SHIPPED, note, "order.shipped");
    }

    @Transactional
    public AdminDetail deliver(UUID id, int version) {
        return move(lock(id, version), OrderStatus.DELIVERED, null, "order.delivered");
    }

    /** Vale aunque el plazo para pagar haya pasado: el dinero ya está en el banco o en la mano. */
    @Transactional
    public AdminDetail verifyPayment(UUID id, Method method, BigDecimal amount, String bankReference, String note,
            int version) {
        Order order = lock(id, version);
        OrderStatus from = order.status();
        order.moveTo(OrderStatus.PAID);
        requireTotal(order, amount, "El abono debe ser de Bs %s exactos. Si llegó otro monto, acláralo antes.");
        requireNoReference(method, bankReference);
        payments.insert(id, Kind.PAYMENT, method, amount, bankReference, note, seller());
        return done(order, from, null, "payment.verified",
                Map.of("amount", OrderViews.text(amount), "method", method));
    }

    @Transactional
    public AdminDetail refund(UUID id, Method method, BigDecimal amount, String bankReference, String reason,
            int version) {
        Order order = lock(id, version);
        OrderStatus from = order.status();
        order.moveTo(OrderStatus.REFUNDED);
        requireTotal(order, amount, "Solo se registra la devolución completa: Bs %s.");
        requireNoReference(method, bankReference);
        payments.insert(id, Kind.REFUND, method, amount, bankReference, reason, seller());
        return done(order, from, reason, "payment.refunded",
                Map.of("amount", OrderViews.text(amount), "method", method));
    }

    /** El enlace anterior deja de abrir. El nuevo solo se entrega aquí: en la base queda su huella. */
    @Transactional
    public NewLink newLink(UUID id, int version) {
        Order order = lock(id, version);
        String token = SecureTokens.newToken();
        order.changeLink(SecureTokens.sha256(token), settings.current().accessDeadline());
        orders.flush();
        audit.record("order.link_renewed", "order", id, Map.of("reference", order.reference()));
        return new NewLink(token, reader.forSeller(order));
    }

    // --- Cliente: con su enlace o con su cuenta, el mismo caso de uso ---

    /**
     * Acepta la revisión que la persona está viendo. Repetirlo no cambia nada; si el vendedor envió otra
     * mientras tanto, hay que revisarla primero.
     *
     * @param order      pedido ya autorizado y bloqueado
     * @param customerId {@code null} si entró con el enlace: no se sabe quién es
     */
    void accept(Order order, int revision, UUID customerId) {
        SellerQuote quote = quotes.findCurrent(order.id()).orElseThrow(Order::invalidStep);
        if (quote.revision() != revision) {
            throw ApiException.conflict("QUOTE_CHANGED", "Te enviamos otra cotización. Revísala antes de aceptar.");
        }
        OrderStatus from = order.status();
        if (from == OrderStatus.CONFIRMED) {
            return;
        }
        if (from == OrderStatus.PENDING_ACCEPTANCE && !quote.expiresAt().isAfter(Instant.now())) {
            throw ApiException.conflict("QUOTE_EXPIRED", "Esta cotización venció. Escríbenos y te enviamos otra.");
        }
        OrderSettings rules = settings.current();
        order.accept(rules.paymentDeadline());
        order.keepLinkUntil(rules.accessDeadline());
        quotes.markAccepted(quote.id());
        orders.flush();
        logs.record(order.id(), from, order.status(), customerId == null ? "GUEST" : "CUSTOMER", customerId, null);
        audit.record("order.accepted", "order", order.id(),
                Map.of("revision", revision, "total", OrderViews.text(order.total())));
    }

    /** El QR solo existe para quien aceptó el total y todavía puede pagar. */
    MediaService.Original qr(Order order) {
        if (order.status() != OrderStatus.CONFIRMED || !order.expiresAt().isAfter(Instant.now())) {
            throw ApiException.conflict("QR_NOT_AVAILABLE", "Este pedido no está listo para pagar.");
        }
        return media.original(quotes.findCurrent(order.id()).orElseThrow().qrAssetId(), MediaPurpose.QR);
    }

    // --- Comunes ---

    private AdminDetail move(Order order, OrderStatus to, String reason, String action) {
        OrderStatus from = order.status();
        order.moveTo(to);
        return done(order, from, reason, action, Map.of());
    }

    private AdminDetail done(Order order, OrderStatus from, String reason, String action, Map<String, ?> data) {
        // Mientras el vendedor atiende el pedido, el enlace del cliente no debe vencer.
        order.keepLinkUntil(settings.current().accessDeadline());
        orders.flush();
        logs.record(order.id(), from, order.status(), "ADMIN", seller(), reason);
        Map<String, Object> changes = new HashMap<>(data);
        changes.put("reference", order.reference());
        changes.put("status", Map.of("before", from, "after", order.status()));
        audit.record(action, "order", order.id(), changes);
        return reader.forSeller(order);
    }

    private Order lock(UUID id, int version) {
        Order order = orders.lockById(id).orElseThrow(ApiException::notFound);
        if (order.version() != version) {
            throw ApiException.staleVersion();
        }
        return order;
    }

    private List<OrderItem> quotedItems(Order order, Proposal proposal) {
        Map<UUID, Integer> quantities = new HashMap<>();
        for (Line line : proposal.lines()) {
            if (quantities.put(line.offerId(), line.quantity()) != null) {
                throw ApiException.invalidField("lines", "Hay un producto repetido.");
            }
        }
        Map<UUID, Offer> today = proposal.currentPrices() ? offers.today(order.items()) : Map.of();
        Map<UUID, List<ItemComponent>> sold = components.find(order.id(), order.items());
        List<OrderItem> items = new ArrayList<>();
        for (OrderItem item : order.items()) {
            Integer quantity = quantities.remove(item.offerId());
            if (quantity != null && quantity > 0) {
                Offer offer = today.get(item.offerId());
                boolean same = offer != null && offer.hasSameContent(sold.getOrDefault(item.offerId(), List.of()));
                items.add(item.with(quantity, same ? offer.price() : item.unitPrice()));
            }
        }
        if (!quantities.isEmpty()) {
            throw ApiException.invalidField("lines", "Solo se pueden cotizar productos del pedido.");
        }
        if (items.isEmpty()) {
            throw ApiException.invalidField("lines", "Deja al menos un producto. Si no hay ninguno, cancela el pedido.");
        }
        return items;
    }

    private static void requireTotal(Order order, BigDecimal amount, String message) {
        if (amount.compareTo(order.total()) != 0) {
            throw ApiException.invalidField("amount", message.formatted(OrderViews.local(order.total())));
        }
    }

    private static void requireNoReference(Method method, String bankReference) {
        if (method == Method.CASH && bankReference != null) {
            throw ApiException.invalidField("bankReference", "El efectivo no lleva número de operación.");
        }
    }

    private static UUID seller() {
        return CurrentPrincipal.requireId(PrincipalType.ADMIN);
    }
}
