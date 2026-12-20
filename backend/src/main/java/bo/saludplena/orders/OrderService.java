package bo.saludplena.orders;

import bo.saludplena.brands.BrandOrders;
import bo.saludplena.catalog.ProductDirectory;
import bo.saludplena.customers.CustomerDirectory;
import bo.saludplena.customers.CustomerDirectory.SavedAddress;
import bo.saludplena.media.MediaService;
import bo.saludplena.orders.OrderViews.Quote;
import bo.saludplena.orders.OrderViews.QuoteLine;
import bo.saludplena.orders.OrderViews.Registered;
import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.security.PayloadCipher;
import bo.saludplena.security.PrincipalType;
import bo.saludplena.security.RateLimiter;
import bo.saludplena.security.SecureTokens;
import bo.saludplena.security.SessionPrincipal;
import bo.saludplena.shared.web.ApiException;
import bo.saludplena.shared.web.PageResponse;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Registro y consulta de pedidos. Invitados y clientes pasan por los mismos métodos (ADR-0005): solo cambia de
 * dónde sale la identidad. Los precios salen siempre del catálogo, nunca del navegador.
 */
@Service
@EnableConfigurationProperties(OrderProperties.class)
class OrderService implements BrandOrders {

    /** @param addressId dirección guardada que se copia al pedido; solo con cuenta, y entonces da la ciudad */
    record Request(boolean withAccount, List<OrderLine> lines, Order.Contact contact, UUID addressId) {
    }

    private static final Logger log = LoggerFactory.getLogger(OrderService.class);

    private final OrderRepository orders;
    private final OrderLogRepository logs;
    private final ProductDirectory products;
    private final OfferCatalog offers;
    private final ComponentRepository components;
    private final CustomerDirectory customers;
    private final PayloadCipher cipher;
    private final RateLimiter limiter;
    private final JsonMapper json;
    private final OrderProperties properties;
    private final OrderSettingsService settings;
    private final OrderSearchRepository search;
    private final OrderReader reader;
    private final OrderFlowService flow;

    OrderService(OrderRepository orders, OrderLogRepository logs, ProductDirectory products,
            OfferCatalog offers, ComponentRepository components, CustomerDirectory customers, PayloadCipher cipher, RateLimiter limiter, JsonMapper json,
            OrderProperties properties, OrderSettingsService settings, OrderSearchRepository search,
            OrderReader reader, OrderFlowService flow) {
        this.orders = orders;
        this.logs = logs;
        this.products = products;
        this.offers = offers;
        this.components = components;
        this.customers = customers;
        this.cipher = cipher;
        this.limiter = limiter;
        this.json = json;
        this.properties = properties;
        this.settings = settings;
        this.search = search;
        this.reader = reader;
        this.flow = flow;
    }

    /** Precios y disponibilidad de ahora. No reserva nada ni compromete el precio. */
    @Transactional(readOnly = true)
    public Quote quote(List<OrderLine> lines, String ip) {
        limiter.hit("order-quote-ip", ip);
        Map<OrderLine, Offer> found = offers.find(lines);
        List<QuoteLine> quoted = lines.stream().filter(found::containsKey)
                .map(line -> QuoteLine.of(line, found.get(line))).toList();
        BigDecimal subtotal = lines.stream()
                .filter(line -> found.containsKey(line) && found.get(line).canBeOrdered())
                .map(line -> found.get(line).total(line.quantity()))
                .reduce(BigDecimal.ZERO.setScale(2), BigDecimal::add);
        List<OrderLine> missing = lines.stream().filter(line -> !found.containsKey(line)).toList();
        return new Quote(quoted,
                missing.stream().filter(line -> !line.isBundle()).map(OrderLine::slug).distinct().toList(),
                missing.stream().filter(OrderLine::isBundle).map(OrderLine::slug).distinct().toList(),
                OrderViews.text(subtotal), OrderViews.CURRENCY);
    }

    /**
     * Registra la solicitud una sola vez por clave. Repetir la clave con el mismo contenido y la misma identidad
     * devuelve la misma respuesta; con cualquier diferencia, 409.
     */
    @Transactional
    public Registered register(Request request, String idempotencyKey, String ip) {
        UUID customerId = request.withAccount() ? requireCustomer() : null;
        String keyHash = SecureTokens.sha256(idempotencyKey);
        String requestHash = SecureTokens.sha256(customerId + json.writeValueAsString(request));
        Optional<OrderLogRepository.Attempt> previous = logs.findAttempt(keyHash);
        if (previous.isPresent()) {
            return repeat(previous.get(), requestHash);
        }
        limiter.hit("order-ip", ip);
        OrderSettings rules = settings.current();
        requireRules(request, rules.values());
        UUID id = UUID.randomUUID();
        Registered result = new Registered(newReference(), SecureTokens.newToken());
        Instant now = Instant.now();
        byte[] response = cipher.encrypt(json.writeValueAsString(result), id.toString());
        // Con dos envíos a la vez, el segundo espera aquí al primero.
        if (!logs.claim(keyHash, requestHash, id, response, now.plus(properties.responseTtl()))) {
            return repeat(logs.findAttempt(keyHash).orElseThrow(), requestHash);
        }
        SavedAddress address = address(customerId, request.addressId());
        List<Sold> sold = sold(request.lines());
        orders.saveAndFlush(new Order(id, result.reference(), customerId, SecureTokens.sha256(result.token()),
                rules.accessDeadline(), rules.requestDeadline(),
                contact(request.contact(), address), delivery(address),
                sold.stream().map(line -> OrderItem.of(line.offer(), line.quantity())).toList()));
        for (int i = 0; i < sold.size(); i++) {
            components.insert(id, i, sold.get(i).offer().components());
        }
        logs.record(id, null, OrderStatus.PENDING_CONFIRMATION, customerId == null ? "GUEST" : "CUSTOMER",
                customerId, null);
        return result;
    }

    /** El límite solo cuenta los intentos fallidos: quien tiene su enlace puede abrirlo cuanto quiera. */
    @Transactional(readOnly = true)
    public OrderViews.PrivateDetail byToken(String token, String ip) {
        return orders.findByAccess(SecureTokens.sha256(token), Instant.now())
                .map(order -> new OrderViews.PrivateDetail(reader.forCustomer(order), order.accessExpiresAt()))
                .orElseThrow(() -> wrongLink(ip));
    }

    @Transactional
    public OrderViews.PrivateDetail acceptByToken(String token, int revision, String ip) {
        Order order = orders.lockByAccess(SecureTokens.sha256(token), Instant.now())
                .orElseThrow(() -> wrongLink(ip));
        flow.accept(order, revision, null);
        return new OrderViews.PrivateDetail(reader.forCustomer(order), order.accessExpiresAt());
    }

    @Transactional(readOnly = true)
    public MediaService.Original qrByToken(String token, String ip) {
        return flow.qr(orders.findByAccess(SecureTokens.sha256(token), Instant.now())
                .orElseThrow(() -> wrongLink(ip)));
    }

    @Transactional(readOnly = true)
    public PageResponse<OrderViews.Summary> own(int page, int size) {
        return history(currentCustomer(), page, size);
    }

    @Transactional(readOnly = true)
    public PageResponse<OrderViews.Summary> customerHistory(UUID customerId, int page, int size) {
        if (!customers.exists(customerId)) {
            throw ApiException.notFound();
        }
        return history(customerId, page, size);
    }

    private PageResponse<OrderViews.Summary> history(UUID customerId, int page, int size) {
        int safePage = PageResponse.clampPage(page);
        int safeSize = PageResponse.clampSize(size);
        Page<OrderRepository.Summary> found = orders.findOwned(customerId, PageRequest.of(safePage, safeSize));
        return new PageResponse<>(found.map(OrderViews.Summary::of).getContent(), safePage, safeSize,
                found.getTotalElements());
    }

    @Transactional(readOnly = true)
    public OrderViews.Detail own(UUID id) {
        return reader.forCustomer(findOwn(id));
    }

    @Transactional
    public OrderViews.Detail acceptOwn(UUID id, int revision) {
        UUID customerId = currentCustomer();
        Order order = orders.lockOwned(id, customerId).orElseThrow(ApiException::notFound);
        flow.accept(order, revision, customerId);
        return reader.forCustomer(order);
    }

    @Transactional(readOnly = true)
    public MediaService.Original ownQr(UUID id) {
        return flow.qr(findOwn(id));
    }

    record StoreSummary(long pending, long awaitingAcceptance, long confirmed, long verifiedPayments,
            long publishedProducts) {
    }

    @Transactional(readOnly = true)
    public StoreSummary summary() {
        OrderSearchRepository.Counts counts = search.counts();
        return new StoreSummary(counts.pending(), counts.awaitingAcceptance(), counts.confirmed(),
                counts.verifiedPayments(), products.countPublished());
    }

    /** Lista del panel. Sin estados, todos. */
    @Transactional(readOnly = true)
    public PageResponse<OrderSearchRepository.Row> search(String query, List<OrderStatus> statuses, int page,
            int size) {
        String text = query.strip();
        List<OrderStatus> wanted = statuses.isEmpty() ? List.of(OrderStatus.values()) : statuses;
        int safePage = PageResponse.clampPage(page);
        int safeSize = PageResponse.clampSize(size);
        return new PageResponse<>(search.find(text, wanted, safePage, safeSize), safePage, safeSize,
                search.count(text, wanted));
    }

    @Transactional(readOnly = true)
    public OrderViews.AdminDetail forSeller(UUID id) {
        return reader.forSeller(orders.findById(id).orElseThrow(ApiException::notFound));
    }

    /** Lo que tendría hoy ese pedido. No crea nada: la persona decide qué lleva al carrito. */
    @Transactional(readOnly = true)
    public List<OrderViews.ReorderLine> reorder(UUID id) {
        List<OrderItem> items = findOwn(id).items();
        Map<UUID, Offer> today = offers.today(items);
        Map<UUID, List<ItemComponent>> sold = components.find(id, items);
        return items.stream().map(item -> OrderViews.ReorderLine.of(item, today.get(item.offerId()),
                sold.getOrDefault(item.offerId(), List.of()))).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<PendingOrder> pendingOrders(UUID brandId) {
        return logs.findPending(brandId);
    }

    @Scheduled(fixedDelayString = "${saludplena.orders.expiry-check}",
            initialDelayString = "${saludplena.orders.expiry-check}")
    @Transactional
    public void expireOverdue() {
        int expired = logs.expireOverdue();
        if (expired > 0) {
            log.info("{} pedidos vencieron sin confirmarse o aceptarse", expired);
        }
        logs.forgetResponses();
    }

    private Registered repeat(OrderLogRepository.Attempt attempt, String requestHash) {
        if (!attempt.requestHash().equals(requestHash)) {
            throw ApiException.conflict("IDEMPOTENCY_CONFLICT",
                    "Este envío ya se usó para otro pedido. Vuelve a intentarlo.");
        }
        if (attempt.response() == null) {
            throw ApiException.conflict("ALREADY_REGISTERED",
                    "Este pedido ya se registró. Búscalo en tu enlace o escríbenos.");
        }
        return json.readValue(cipher.decrypt(attempt.response(), attempt.orderId().toString()), Registered.class);
    }

    /**
     * Compara lo que vio la persona con el catálogo actual. Si algo cambió no registra nada: explica cada
     * diferencia para que decida con los datos nuevos.
     */
    private List<Sold> sold(List<OrderLine> lines) {
        Map<OrderLine, Offer> found = offers.find(lines);
        List<Map<String, String>> changes = new ArrayList<>();
        Set<UUID> seen = new HashSet<>();
        List<Sold> sold = new ArrayList<>();
        for (int i = 0; i < lines.size(); i++) {
            OrderLine line = lines.get(i);
            Offer offer = found.get(line);
            String change = change(line, offer);
            if (change != null) {
                changes.add(Map.of("field", "items[" + i + "]", "message", change));
            } else if (!seen.add(offer.id())) {
                throw ApiException.invalidField("items[" + i + "]", offer.isBundle() ? "Este combo está repetido." : "Este producto está repetido.");
            } else {
                sold.add(new Sold(offer, line.quantity()));
            }
        }
        if (!changes.isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "ORDER_CHANGED",
                    "Algo cambió en la tienda mientras preparabas tu pedido. Todavía no lo registramos.", changes);
        }
        return sold;
    }

    private record Sold(Offer offer, int quantity) {
    }

    private static String change(OrderLine line, Offer offer) {
        if (offer == null) {
            return line.isBundle() ? "Un combo de tu pedido ya no está en la tienda."
                    : "Un producto de tu pedido ya no está en la tienda.";
        }
        if (!offer.canBeOrdered()) {
            return "«%s» se agotó.".formatted(offer.name());
        }
        return offer.price().compareTo(new BigDecimal(line.shownPrice())) == 0 ? null
                : "«%s» ahora cuesta Bs %s (antes, Bs %s).".formatted(offer.name(), OrderViews.local(offer.price()),
                        OrderViews.local(new BigDecimal(line.shownPrice())));
    }

    private static void requireRules(Request request, OrderSettings.Values rules) {
        if (request.lines().size() > rules.maxProducts()) {
            throw ApiException.invalidField("items",
                    "Puedes pedir hasta %d productos distintos.".formatted(rules.maxProducts()));
        }
        if (request.lines().stream().anyMatch(line -> line.quantity() > rules.maxQuantity())) {
            throw ApiException.invalidField("items",
                    "Puedes pedir hasta %d unidades de cada producto.".formatted(rules.maxQuantity()));
        }
        if (rules.nameRequired() && request.contact().name() == null) {
            throw ApiException.invalidField("contactName", "Escribe tu nombre.");
        }
        if (rules.phoneRequired() && request.contact().phone() == null) {
            throw ApiException.invalidField("contactPhone", "Escribe tu teléfono.");
        }
    }

    private ApiException wrongLink(String ip) {
        limiter.hit("order-token-ip", ip);
        return ApiException.notFound();
    }

    private SavedAddress address(UUID customerId, UUID addressId) {
        if (addressId == null) {
            return null;
        }
        return customers.findAddress(customerId, addressId).orElseThrow(() ->
                ApiException.invalidField("addressId", "Esa dirección ya no está en tu cuenta. Elige otra."));
    }

    private static Order.Contact contact(Order.Contact given, SavedAddress address) {
        return address == null ? given
                : new Order.Contact(address.city(), given.name(), given.phone(), given.note());
    }

    private static Order.Delivery delivery(SavedAddress a) {
        return a == null ? null : new Order.Delivery(a.recipient(), a.addressLine(), a.reference(), a.phone());
    }

    private String newReference() {
        String reference;
        do {
            reference = "SP-" + SecureTokens.newReadableCode(5);
        } while (orders.existsByReference(reference));
        return reference;
    }

    private Order findOwn(UUID id) {
        return orders.findOwned(id, currentCustomer()).orElseThrow(ApiException::notFound);
    }

    private static UUID currentCustomer() {
        return CurrentPrincipal.requireId(PrincipalType.CUSTOMER);
    }

    /** Esta ruta es pública: sin sesión hay que decirlo, no dar por hecho que es un invitado. */
    private static UUID requireCustomer() {
        SessionPrincipal principal = CurrentPrincipal.get().orElseThrow(() -> new ApiException(
                HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Tu sesión se cerró. Inicia sesión o sigue como invitado."));
        if (principal.type() != PrincipalType.CUSTOMER) {
            throw ApiException.forbidden("FORBIDDEN", "Entraste con un usuario del panel. Pide como invitado.");
        }
        return principal.id();
    }
}
