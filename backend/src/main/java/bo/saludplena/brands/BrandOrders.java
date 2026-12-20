package bo.saludplena.brands;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Pedidos con productos de una marca. Lo implementa el módulo de pedidos, que es su dueño. */
public interface BrandOrders {

    record PendingOrder(String reference, String status, Instant createdAt) {
    }

    /** Los que todavía no tienen una cotización aceptada. Cambiar precios no los modifica. */
    List<PendingOrder> pendingOrders(UUID brandId);
}
