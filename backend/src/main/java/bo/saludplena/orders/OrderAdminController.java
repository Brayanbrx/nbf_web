package bo.saludplena.orders;

import bo.saludplena.orders.OrderViews.AdminDetail;
import bo.saludplena.orders.PaymentRepository.Method;
import bo.saludplena.shared.web.ApiException;
import bo.saludplena.shared.web.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Cada paso tiene su ruta porque cada uno tiene su permiso. */
@RestController
@RequestMapping("/api/v1/admin/orders")
@Tag(name = "Pedidos (panel)")
class OrderAdminController {

    private static final String AMOUNT = "[0-9]{1,10}(\\.[0-9]{1,2})?";
    private static final String AMOUNT_ERROR = "Escribe un monto con 2 decimales como máximo.";
    private static final String REASON_ERROR = "Escribe el motivo.";
    private static final String METHOD_ERROR = "Elige si fue por banco o en efectivo.";

    /** Lleva el ID del producto o el del combo, según lo que se pidió. */
    record QuoteLineRequest(UUID productId, UUID bundleId, @Min(0) @Max(OrderLine.MAX_QUANTITY) int quantity) {
    }

    record QuoteRequest(
            @NotEmpty @Size(max = OrderLine.MAX_LINES) List<@NotNull @Valid QuoteLineRequest> lines,
            @NotNull Boolean currentPrices,
            @NotNull @Pattern(regexp = AMOUNT, message = AMOUNT_ERROR) String shippingAmount,
            @Size(max = 500) String message,
            @Size(max = 300) String reason,
            @NotNull Integer version) {
    }

    record VersionRequest(@NotNull Integer version) {
    }

    record CancelRequest(@NotBlank(message = REASON_ERROR) @Size(max = 300) String reason,
            @NotNull Integer version) {
    }

    record ShipRequest(@Size(max = 300) String note, @NotNull Integer version) {
    }

    record PaymentRequest(
            @NotNull(message = METHOD_ERROR) Method method,
            @NotNull @Pattern(regexp = AMOUNT, message = AMOUNT_ERROR) String amount,
            @Size(max = 80) String bankReference,
            @Size(max = 300) String note,
            @NotNull Integer version) {
    }

    record RefundRequest(
            @NotNull(message = METHOD_ERROR) Method method,
            @NotNull @Pattern(regexp = AMOUNT, message = AMOUNT_ERROR) String amount,
            @Size(max = 80) String bankReference,
            @NotBlank(message = REASON_ERROR) @Size(max = 300) String reason,
            @NotNull Integer version) {
    }

    private final OrderService orders;
    private final OrderFlowService flow;

    OrderAdminController(OrderService orders, OrderFlowService flow) {
        this.orders = orders;
        this.flow = flow;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('orders.read')")
    @Operation(summary = "Buscar pedidos por referencia, nombre, teléfono o ciudad, del más nuevo al más antiguo")
    PageResponse<OrderSearchRepository.Row> search(
            @RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "") List<OrderStatus> status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = PageResponse.DEFAULT_SIZE) int size) {
        return orders.search(q, status, page, size);
    }

    @GetMapping("/by-customer/{id}")
    @PreAuthorize("hasAuthority('customers.read') and hasAuthority('orders.read')")
    @Operation(summary = "Listar pedidos de la cuenta, sin incluir compras de invitado")
    PageResponse<OrderViews.Summary> byCustomer(@PathVariable UUID id, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = PageResponse.DEFAULT_SIZE) int size) {
        return orders.customerHistory(id, page, size);
    }

    @GetMapping("/summary")
    @PreAuthorize("hasAuthority('analytics.read')")
    @Operation(summary = "Pedidos por atender, pagos verificados históricos y productos visibles en la tienda")
    OrderService.StoreSummary summary() {
        return orders.summary();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('orders.read')")
    @Operation(summary = "Detalle de un pedido; los pagos solo aparecen con payments.read")
    AdminDetail get(@PathVariable UUID id) {
        return orders.forSeller(id);
    }

    @PostMapping("/{id}/confirm")
    @PreAuthorize("hasAuthority('orders.confirm')")
    @Operation(summary = "Enviar al cliente una cotización final; reemplaza a la anterior")
    AdminDetail propose(@PathVariable UUID id, @Valid @RequestBody QuoteRequest body) {
        return flow.propose(id, new OrderFlowService.Proposal(
                body.lines().stream().map(OrderAdminController::line).toList(),
                body.currentPrices(), amount(body.shippingAmount()), clean(body.message()), clean(body.reason())),
                body.version());
    }

    @PostMapping("/{id}/access-link")
    @PreAuthorize("hasAuthority('orders.confirm')")
    @Operation(summary = "Crear otro enlace privado; el anterior deja de abrir")
    OrderFlowService.NewLink newLink(@PathVariable UUID id, @Valid @RequestBody VersionRequest body) {
        return flow.newLink(id, body.version());
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAuthority('orders.cancel')")
    @Operation(summary = "Cancelar un pedido que no se pagó")
    AdminDetail cancel(@PathVariable UUID id, @Valid @RequestBody CancelRequest body) {
        return flow.cancel(id, body.reason().strip(), body.version());
    }

    @PostMapping("/{id}/expire")
    @PreAuthorize("hasAuthority('orders.expire')")
    @Operation(summary = "Marcar como vencido un pedido sin pago que pasó su plazo")
    AdminDetail expire(@PathVariable UUID id, @Valid @RequestBody VersionRequest body) {
        return flow.expire(id, body.version());
    }

    @PostMapping("/{id}/ship")
    @PreAuthorize("hasAuthority('orders.ship')")
    @Operation(summary = "Registrar el envío de un pedido pagado")
    AdminDetail ship(@PathVariable UUID id, @Valid @RequestBody ShipRequest body) {
        return flow.ship(id, clean(body.note()), body.version());
    }

    @PostMapping("/{id}/deliver")
    @PreAuthorize("hasAuthority('orders.deliver')")
    @Operation(summary = "Registrar la entrega, también si se retiró en persona")
    AdminDetail deliver(@PathVariable UUID id, @Valid @RequestBody VersionRequest body) {
        return flow.deliver(id, body.version());
    }

    @PostMapping("/{id}/payments/verify")
    @PreAuthorize("hasAuthority('payments.verify')")
    @Operation(summary = "Registrar el abono completo, después de verlo en el banco o de recibir el efectivo")
    AdminDetail verifyPayment(@PathVariable UUID id, @Valid @RequestBody PaymentRequest body) {
        return flow.verifyPayment(id, body.method(), amount(body.amount()), clean(body.bankReference()),
                clean(body.note()), body.version());
    }

    @PostMapping("/{id}/payments/refund")
    @PreAuthorize("hasAuthority('payments.refund')")
    @Operation(summary = "Registrar la devolución completa ya hecha; no mueve dinero")
    AdminDetail refund(@PathVariable UUID id, @Valid @RequestBody RefundRequest body) {
        return flow.refund(id, body.method(), amount(body.amount()), clean(body.bankReference()),
                body.reason().strip(), body.version());
    }

    private static OrderFlowService.Line line(QuoteLineRequest line) {
        if ((line.productId() == null) == (line.bundleId() == null)) {
            throw ApiException.invalidField("lines", "Cada línea es de un producto o de un combo.");
        }
        return new OrderFlowService.Line(line.productId() != null ? line.productId() : line.bundleId(),
                line.quantity());
    }

    private static BigDecimal amount(String text) {
        return new BigDecimal(text).setScale(2);
    }

    private static String clean(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
