package bo.saludplena.customers;

import bo.saludplena.content.StoreIdentity;
import bo.saludplena.customers.CustomerTokenService.IssuedToken;
import bo.saludplena.notifications.EmailMessage;
import bo.saludplena.notifications.OutboxService;
import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Textos de los correos de cuenta. El token va en el fragmento de la URL ({@code #token=}): el navegador
 * no lo envía al servidor, así que no llega a logs, cabeceras Referer ni analítica.
 */
@Component
class CustomerEmails {

    private static final Duration NOTICE_TTL = Duration.ofDays(1);

    private final OutboxService outbox;
    private final String baseUrl;
    private final StoreIdentity identity;

    CustomerEmails(OutboxService outbox, StoreIdentity identity, @Value("${saludplena.public-base-url}") String baseUrl) {
        this.identity = identity;
        URI uri = URI.create(baseUrl);
        if (!"https".equals(uri.getScheme()) || uri.getHost() == null) {
            throw new IllegalStateException("saludplena.public-base-url debe ser una URL https válida: " + baseUrl);
        }
        this.outbox = outbox;
        this.baseUrl = baseUrl.replaceAll("/+$", "");
    }

    void verification(Customer customer, IssuedToken token) {
        String site = identity.name();
        outbox.enqueue("verify-email:" + token.id(), customer.id(), "VERIFY_EMAIL", new EmailMessage(
                customer.email(), "Confirma tu correo en " + site, """
                Hola, %s:

                Para activar tu cuenta de %s, confirma tu correo aquí:

                %s/verificar-correo#token=%s

                El enlace vale 24 horas y se usa una sola vez.
                Si no creaste esta cuenta, ignora este mensaje.

                %s
                """.formatted(customer.name(), site, baseUrl, token.value(), site)), token.expiresAt());
    }

    void passwordReset(Customer customer, IssuedToken token) {
        String site = identity.name();
        outbox.enqueue("reset-password:" + token.id(), customer.id(), "RESET_PASSWORD", new EmailMessage(
                customer.email(), "Restablece tu contraseña de " + site, """
                Hola, %s:

                Para elegir una contraseña nueva, entra aquí:

                %s/restablecer-contrasena#token=%s

                El enlace vale 30 minutos y se usa una sola vez.
                Si no lo pediste, ignora este mensaje: tu contraseña no cambia.

                %s
                """.formatted(customer.name(), baseUrl, token.value(), site)), token.expiresAt());
    }

    /** Aviso al dueño cuando alguien intenta registrarse con su correo; la web no lo revela. */
    void accountExists(Customer customer) {
        String site = identity.name();
        notice("account-exists", customer, "Ya tienes una cuenta en " + site, """
                Hola, %s:

                Alguien intentó crear una cuenta con este correo, pero ya tienes una.

                Iniciar sesión: %s/iniciar-sesion
                ¿Olvidaste tu contraseña? %s/recuperar-contrasena

                Si no fuiste tú, no necesitas hacer nada.

                %s
                """.formatted(customer.name(), baseUrl, baseUrl, site));
    }

    void passwordChanged(Customer customer) {
        String site = identity.name();
        notice("password-changed", customer, "Cambiaste tu contraseña de " + site, """
                Hola, %s:

                La contraseña de tu cuenta se cambió y cerramos las demás sesiones abiertas.

                Si no fuiste tú, restablécela cuanto antes: %s/recuperar-contrasena

                %s
                """.formatted(customer.name(), baseUrl, site));
    }

    private void notice(String event, Customer customer, String subject, String body) {
        outbox.enqueue(event + ":" + UUID.randomUUID(), customer.id(), event.toUpperCase().replace('-', '_'),
                new EmailMessage(customer.email(), subject, body), Instant.now().plus(NOTICE_TTL));
    }
}
