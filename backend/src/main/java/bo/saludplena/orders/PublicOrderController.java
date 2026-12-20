package bo.saludplena.orders;

import bo.saludplena.shared.web.ApiException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Null;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Compra sin cuenta o con ella. Toda respuesta de la API va con {@code Cache-Control: no-store}. */
@RestController
@RequestMapping("/api/v1/public/orders")
@Tag(name = "Pedidos")
class PublicOrderController {

    private static final String SLUG = "[a-z0-9]+(-[a-z0-9]+)*";
    private static final String BEARER = "Bearer ";

    enum Mode {
        /** Sin cuenta, aunque haya una sesión abierta. */
        GUEST,
        ACCOUNT
    }

    /** Lleva {@code product} o {@code bundle}: la dirección de un producto o la de un combo. */
    record QuoteItem(
            @Size(max = 80) @Pattern(regexp = SLUG) String product,
            @Size(max = 80) @Pattern(regexp = SLUG) String bundle,
            @Min(1) @Max(OrderLine.MAX_QUANTITY) int quantity) {
    }

    record QuoteRequest(@NotEmpty @Size(max = OrderLine.MAX_LINES) List<@NotNull @Valid QuoteItem> items) {
    }

    /** Lleva {@code product} o {@code bundle}, igual que al cotizar. */
    record OrderItemRequest(
            @Size(max = 80) @Pattern(regexp = SLUG) String product,
            @Size(max = 80) @Pattern(regexp = SLUG) String bundle,
            @Min(1) @Max(OrderLine.MAX_QUANTITY) int quantity,
            @NotNull @Pattern(regexp = "[0-9]{1,10}\\.[0-9]{2}") String shownPrice) {
    }

    record OrderRequest(
            @NotNull Mode mode,
            @NotEmpty @Size(max = OrderLine.MAX_LINES) List<@NotNull @Valid OrderItemRequest> items,
            @Size(max = 80) String city,
            @Size(max = 120) String contactName,
            @Pattern(regexp = "^$|^\\+?[0-9][0-9 -]{5,18}$", message = "Escribe un teléfono válido, solo números.")
            String contactPhone,
            @Size(max = 500) String note,
            UUID addressId,
            @Null(message = "La identidad sale de la sesión.") String customerId) {
    }

    /** @param revision la que la persona está viendo */
    record AcceptRequest(@NotNull Integer revision) {
    }

    private final OrderService orders;

    PublicOrderController(OrderService orders) {
        this.orders = orders;
    }

    @PostMapping("/quote")
    @Operation(summary = "Precios y disponibilidad vigentes del carrito; no registra nada")
    OrderViews.Quote quote(@Valid @RequestBody QuoteRequest body, HttpServletRequest request) {
        return orders.quote(
                body.items().stream().map(i -> line(i.product(), i.bundle(), i.quantity(), null)).toList(),
                request.getRemoteAddr());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Registrar una solicitud, como invitado o con la cuenta de la sesión",
            description = "Repetir la misma Idempotency-Key con el mismo contenido devuelve el mismo pedido. "
                    + "Si un precio o la disponibilidad cambiaron, responde 409 ORDER_CHANGED y no registra nada.")
    OrderViews.Registered register(@Valid @RequestBody OrderRequest body,
            @RequestHeader("Idempotency-Key") UUID idempotencyKey, HttpServletRequest request) {
        boolean withAccount = body.mode() == Mode.ACCOUNT;
        if (body.addressId() != null && !withAccount) {
            throw ApiException.invalidField("addressId", "Las direcciones guardadas son de una cuenta.");
        }
        if (body.addressId() == null && blankToNull(body.city()) == null) {
            throw ApiException.invalidField("city", "Escribe tu ciudad.");
        }
        List<OrderLine> lines = body.items().stream()
                .map(i -> line(i.product(), i.bundle(), i.quantity(), i.shownPrice())).toList();
        return orders.register(new OrderService.Request(withAccount, lines,
                new Order.Contact(blankToNull(body.city()), blankToNull(body.contactName()),
                        blankToNull(body.contactPhone()), blankToNull(body.note())),
                body.addressId()), idempotencyKey.toString(), request.getRemoteAddr());
    }

    /** El token va en una cabecera, no en la ruta: así no queda en ningún registro de accesos (ADR-0009). */
    @GetMapping("/private")
    @Operation(summary = "Consultar un pedido con su enlace privado (Authorization: Bearer token)")
    OrderViews.PrivateDetail byToken(
            @Parameter(hidden = true) @RequestHeader(name = "Authorization", required = false) String authorization,
            HttpServletRequest request) {
        return orders.byToken(token(authorization), request.getRemoteAddr());
    }

    @PostMapping("/private/accept-quote")
    @Operation(summary = "Aceptar la cotización vigente con el enlace privado")
    OrderViews.PrivateDetail accept(
            @Parameter(hidden = true) @RequestHeader(name = "Authorization", required = false) String authorization,
            @Valid @RequestBody AcceptRequest body, HttpServletRequest request) {
        return orders.acceptByToken(token(authorization), body.revision(), request.getRemoteAddr());
    }

    @GetMapping("/private/qr")
    @Operation(summary = "Imagen del QR de cobro, solo mientras el pedido aceptado espera el pago")
    ResponseEntity<byte[]> qr(
            @Parameter(hidden = true) @RequestHeader(name = "Authorization", required = false) String authorization,
            HttpServletRequest request) {
        return OrderSettingsController.image(orders.qrByToken(token(authorization), request.getRemoteAddr()));
    }

    private static OrderLine line(String product, String bundle, int quantity, String shownPrice) {
        if ((product == null) == (bundle == null)) {
            throw ApiException.invalidField("items", "Cada línea es de un producto o de un combo.");
        }
        return new OrderLine(product, bundle, quantity, shownPrice);
    }

    private static String token(String authorization) {
        if (authorization == null || !authorization.startsWith(BEARER)) {
            throw ApiException.notFound();
        }
        return authorization.substring(BEARER.length());
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
