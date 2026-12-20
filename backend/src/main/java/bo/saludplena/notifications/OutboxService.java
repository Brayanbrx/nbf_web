package bo.saludplena.notifications;

import bo.saludplena.security.PayloadCipher;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Encola correos en la misma transacción que el cambio que los origina. Un fallo del SMTP nunca afecta a
 * esa operación: {@link OutboxWorker} los envía después, con reintentos.
 */
@Service
public class OutboxService {

    private final OutboxRepository repository;
    private final PayloadCipher cipher;
    private final JsonMapper json;

    OutboxService(OutboxRepository repository, PayloadCipher cipher, JsonMapper json) {
        this.repository = repository;
        this.cipher = cipher;
        this.json = json;
    }

    /**
     * @param eventKey  clave única del evento: encolar dos veces la misma no duplica el correo
     * @param expiresAt pasado este momento ya no se envía (p. ej. el enlace habría vencido)
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void enqueue(String eventKey, UUID customerId, String template, EmailMessage message, Instant expiresAt) {
        UUID id = UUID.randomUUID();
        byte[] payload = cipher.encrypt(json.writeValueAsString(message), id.toString());
        repository.insert(id, eventKey, customerId, template, payload, expiresAt);
    }
}
