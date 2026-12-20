package bo.saludplena.support;

import bo.saludplena.notifications.EmailDeliveryException;
import bo.saludplena.notifications.EmailMessage;
import bo.saludplena.notifications.EmailSender;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Sustituye al SMTP en las pruebas: guarda los correos o simula que el servidor está caído. */
public class RecordingEmailSender implements EmailSender {

    private static final Pattern TOKEN = Pattern.compile("#token=([A-Za-z0-9_-]{43})");

    private final List<EmailMessage> sent = new CopyOnWriteArrayList<>();
    private volatile boolean down;

    @Override
    public void send(EmailMessage message) {
        if (down) {
            throw new EmailDeliveryException("SMTP caído (simulado)", null);
        }
        sent.add(message);
    }

    public void setDown(boolean value) {
        down = value;
    }

    public List<EmailMessage> to(String address) {
        return sent.stream().filter(m -> m.to().equals(address)).toList();
    }

    /** Token del último correo enviado a esa dirección. */
    public String lastToken(String address) {
        Matcher matcher = TOKEN.matcher(to(address).getLast().textBody());
        if (!matcher.find()) {
            throw new AssertionError("El último correo no trae un token");
        }
        return matcher.group(1);
    }
}
