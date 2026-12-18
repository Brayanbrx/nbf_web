package bo.saludplena.notifications;

import java.util.Objects;

/** Correo de texto plano. El contenido nunca debe incluir tokens en claro fuera del enlace previsto. */
public record EmailMessage(String to, String subject, String textBody) {

    public EmailMessage {
        Objects.requireNonNull(to, "to");
        Objects.requireNonNull(subject, "subject");
        Objects.requireNonNull(textBody, "textBody");
    }
}
