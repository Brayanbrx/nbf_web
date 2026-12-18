package bo.saludplena.notifications;

/** Frontera con el proveedor de correo (SMTP hoy; otro adaptador mañana). */
public interface EmailSender {

    /**
     * Envía el mensaje.
     *
     * @throws EmailDeliveryException si el servidor de correo no está disponible o rechaza el envío
     */
    void send(EmailMessage message);
}
