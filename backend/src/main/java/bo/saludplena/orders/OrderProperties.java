package bo.saludplena.orders;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Lo técnico. Los plazos y límites del negocio se cambian en el panel ({@link OrderSettings}).
 *
 * @param responseTtl plazo para repetir la respuesta de un envío
 */
@ConfigurationProperties("saludplena.orders")
record OrderProperties(Duration responseTtl) {
}
