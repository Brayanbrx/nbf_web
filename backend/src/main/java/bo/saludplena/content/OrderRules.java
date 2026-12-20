package bo.saludplena.content;

/** Lo que la tienda necesita saber para armar un pedido. Lo implementa el módulo de pedidos, que es su dueño. */
public interface OrderRules {

    /**
     * @param maxQuantity unidades de un mismo producto
     * @param maxProducts productos distintos en un pedido
     * @param cashEnabled se puede pagar en efectivo, además del QR
     * @param cashNote    condiciones del efectivo para el cliente; puede ser {@code null}
     */
    record Rules(int maxQuantity, int maxProducts, boolean nameRequired, boolean phoneRequired,
            boolean cashEnabled, String cashNote) {
    }

    Rules rules();
}
