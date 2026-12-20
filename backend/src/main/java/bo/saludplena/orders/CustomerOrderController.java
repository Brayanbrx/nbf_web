package bo.saludplena.orders;

import bo.saludplena.shared.web.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Historial propio. Nunca devuelve enlaces privados; un pedido ajeno responde 404. */
@RestController
@RequestMapping("/api/v1/customer/orders")
@Tag(name = "Mi cuenta")
class CustomerOrderController {

    private final OrderService orders;

    CustomerOrderController(OrderService orders) {
        this.orders = orders;
    }

    @GetMapping
    @Operation(summary = "Pedidos propios, del más nuevo al más antiguo")
    PageResponse<OrderViews.Summary> list(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = PageResponse.DEFAULT_SIZE) int size) {
        return orders.own(page, size);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Detalle de un pedido propio")
    OrderViews.Detail get(@PathVariable UUID id) {
        return orders.own(id);
    }

    @PostMapping("/{id}/accept-quote")
    @Operation(summary = "Aceptar la cotización vigente de un pedido propio")
    OrderViews.Detail accept(@PathVariable UUID id,
            @Valid @RequestBody PublicOrderController.AcceptRequest body) {
        return orders.acceptOwn(id, body.revision());
    }

    @GetMapping("/{id}/qr")
    @Operation(summary = "QR de cobro de un pedido propio que espera el pago")
    ResponseEntity<byte[]> qr(@PathVariable UUID id) {
        return OrderSettingsController.image(orders.ownQr(id));
    }

    @PostMapping("/{id}/reorder-preview")
    @Operation(summary = "Las líneas de un pedido propio con los precios y la disponibilidad de hoy; no crea nada")
    List<OrderViews.ReorderLine> reorder(@PathVariable UUID id) {
        return orders.reorder(id);
    }
}
