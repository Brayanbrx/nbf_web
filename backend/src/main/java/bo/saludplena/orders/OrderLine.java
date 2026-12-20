package bo.saludplena.orders;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Producto o combo, y cantidad, que pide el navegador. Cada uno se identifica por su dirección en la tienda (slug),
 * y solo viene una de las dos: un producto y un combo pueden tener la misma.
 *
 * @param shownPrice precio que vio la persona; solo sirve para avisarle si cambió. {@code null} al cotizar
 */
record OrderLine(String product, @JsonInclude(JsonInclude.Include.NON_NULL) String bundle, int quantity,
        String shownPrice) {

    /** Topes del sistema. Los límites que se aplican están en {@link OrderSettings}. */
    static final int MAX_QUANTITY = 999;
    static final int MAX_LINES = 100;

    @JsonIgnore
    boolean isBundle() {
        return bundle != null;
    }

    String slug() {
        return isBundle() ? bundle : product;
    }
}
