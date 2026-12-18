package bo.saludplena.notifications;

/** El correo no pudo entregarse al servidor SMTP. El mensaje no incluye el destinatario. */
public class EmailDeliveryException extends RuntimeException {

    public EmailDeliveryException(String message, Throwable cause) {
        super(message, cause);
    }
}
