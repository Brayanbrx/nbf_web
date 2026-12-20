package bo.saludplena.orders;

import java.util.Set;

/** Ciclo de un pedido. Solo existen los pasos de {@link #canBecome}; cualquier otro es un 409. */
enum OrderStatus {
    /** Registrado; el vendedor todavía no confirmó existencias ni envío. */
    PENDING_CONFIRMATION,
    /** Cotización final enviada; falta que el cliente la acepte. */
    PENDING_ACCEPTANCE,
    /** Cotización aceptada; falta el pago. */
    CONFIRMED,
    PAID,
    SHIPPED,
    DELIVERED,
    CANCELLED,
    EXPIRED,
    REFUNDED;

    boolean canBecome(OrderStatus status) {
        return next().contains(status);
    }

    private Set<OrderStatus> next() {
        return switch (this) {
            case PENDING_CONFIRMATION -> Set.of(PENDING_ACCEPTANCE, CANCELLED, EXPIRED);
            // A sí mismo: otra revisión de la cotización.
            case PENDING_ACCEPTANCE -> Set.of(PENDING_ACCEPTANCE, CONFIRMED, CANCELLED, EXPIRED);
            case CONFIRMED -> Set.of(PENDING_ACCEPTANCE, PAID, CANCELLED, EXPIRED);
            case PAID -> Set.of(SHIPPED, DELIVERED, REFUNDED);
            case SHIPPED -> Set.of(DELIVERED, REFUNDED);
            case DELIVERED -> Set.of(REFUNDED);
            case CANCELLED, EXPIRED, REFUNDED -> Set.of();
        };
    }
}
