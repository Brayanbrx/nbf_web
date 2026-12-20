package bo.saludplena.orders;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Lo que llevaba cada combo el día del pedido. Se escribe una vez y no se modifica. */
@Repository
class ComponentRepository {

    private final JdbcClient jdbc;

    ComponentRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** @param position lugar de la línea en el pedido, que ya debe estar guardada */
    void insert(UUID orderId, int position, List<ItemComponent> components) {
        for (int i = 0; i < components.size(); i++) {
            ItemComponent c = components.get(i);
            jdbc.sql("""
                    INSERT INTO order_item_components (order_id, position, sort_order, product_id, brand_id, sku,
                        product_name, brand_name, net_content, quantity)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """)
                    .params(orderId, position, i, c.productId(), c.brandId(), c.sku(), c.productName(), c.brandName(),
                            c.netContent(), c.quantity())
                    .update();
        }
    }

    /** Por el ID del combo, que no se repite en un pedido. Sin combos no consulta nada. */
    Map<UUID, List<ItemComponent>> find(UUID orderId, Collection<OrderItem> items) {
        Map<UUID, List<ItemComponent>> result = new HashMap<>();
        if (items.stream().noneMatch(OrderItem::isBundle)) {
            return result;
        }
        jdbc.sql("""
                SELECT i.bundle_id, c.* FROM order_item_components c
                JOIN order_items i ON i.order_id = c.order_id AND i.position = c.position
                WHERE c.order_id = ? ORDER BY c.position, c.sort_order
                """)
                .param(orderId)
                .query(rs -> {
                    result.computeIfAbsent(rs.getObject("bundle_id", UUID.class), id -> new ArrayList<>())
                            .add(new ItemComponent(rs.getObject("product_id", UUID.class),
                                    rs.getObject("brand_id", UUID.class), rs.getString("sku"),
                                    rs.getString("product_name"), rs.getString("brand_name"),
                                    rs.getString("net_content"), rs.getInt("quantity")));
                });
        return result;
    }
}
