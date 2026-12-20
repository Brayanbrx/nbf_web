package bo.saludplena.content;

/** Lo que la tienda necesita saber para armar un pedido. Lo implementa el módulo de pedidos, que es su dueño. */
public interface OrderRules {

    /**
     * @param maxQuantity unidades de un mismo producto
     * @param maxProducts productos distintos en un pedido
     */
    record Rules(int maxQuantity, int maxProducts, boolean nameRequired, boolean phoneRequired) {
    }

    Rules rules();
}
