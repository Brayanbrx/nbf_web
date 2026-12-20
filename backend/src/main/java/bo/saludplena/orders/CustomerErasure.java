package bo.saludplena.orders;

import bo.saludplena.customers.CustomerErased;
import bo.saludplena.shared.web.ApiException;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Al borrar los datos de una persona, sus pedidos conservan productos, importes, ciudad y fechas. Nada más. */
@Component
class CustomerErasure {

    private final JdbcClient jdbc;

    CustomerErasure(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @EventListener
    void on(CustomerErased event) {
        boolean open = jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM orders WHERE customer_id = ?
                    AND status IN ('PENDING_CONFIRMATION', 'PENDING_ACCEPTANCE', 'CONFIRMED', 'PAID', 'SHIPPED'))
                """).param(event.customerId()).query(Boolean.class).single();
        if (open) {
            throw ApiException.conflict("CUSTOMER_HAS_OPEN_ORDERS",
                    "La cuenta tiene pedidos en curso. Termínalos o cancélalos antes.");
        }
        jdbc.sql("""
                UPDATE orders SET contact_name = NULL, contact_phone = NULL, note = NULL, delivery_recipient = NULL,
                    delivery_address = NULL, delivery_reference = NULL, delivery_phone = NULL,
                    access_token_hash = NULL, version = version + 1, updated_at = now()
                WHERE customer_id = ?
                """).param(event.customerId()).update();
    }
}
