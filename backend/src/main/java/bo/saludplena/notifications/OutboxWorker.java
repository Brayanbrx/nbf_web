package bo.saludplena.notifications;

import bo.saludplena.notifications.OutboxRepository.PendingEmail;
import bo.saludplena.security.PayloadCipher;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/** Envía los correos pendientes. Los logs llevan ID y plantilla, nunca el destinatario ni el enlace. */
@Component
class OutboxWorker {

    private static final Logger log = LoggerFactory.getLogger(OutboxWorker.class);
    private static final Duration LEASE = Duration.ofMinutes(2);
    private static final int BATCH = 20;
    /** Espera tras cada intento fallido; al agotarse, el correo queda como FAILED. */
    private static final List<Duration> BACKOFF = List.of(
            Duration.ofSeconds(30), Duration.ofMinutes(2), Duration.ofMinutes(5),
            Duration.ofMinutes(10), Duration.ofMinutes(30));

    private final OutboxRepository repository;
    private final EmailSender sender;
    private final PayloadCipher cipher;
    private final JsonMapper json;

    OutboxWorker(OutboxRepository repository, EmailSender sender, PayloadCipher cipher, JsonMapper json) {
        this.repository = repository;
        this.sender = sender;
        this.cipher = cipher;
        this.json = json;
    }

    @Scheduled(fixedDelayString = "${saludplena.outbox.poll-delay}",
            initialDelayString = "${saludplena.outbox.poll-delay}")
    void processPending() {
        int expired = repository.expireOverdue();
        if (expired > 0) {
            log.warn("{} correos vencieron sin enviarse", expired);
        }
        for (int i = 0; i < BATCH; i++) {
            Optional<PendingEmail> next = repository.claimNext(LEASE);
            if (next.isEmpty()) {
                return;
            }
            deliver(next.get());
        }
    }

    private void deliver(PendingEmail email) {
        try {
            sender.send(json.readValue(cipher.decrypt(email.payload(), email.id().toString()), EmailMessage.class));
            repository.complete(email.id(), "SENT");
        } catch (RuntimeException ex) {
            if (email.attempt() > BACKOFF.size()) {
                repository.complete(email.id(), "FAILED");
                log.error("Correo {} ({}) descartado tras {} intentos: {}",
                        email.id(), email.template(), email.attempt(), ex.getClass().getSimpleName());
            } else {
                repository.retryAfter(email.id(), BACKOFF.get(email.attempt() - 1));
                log.warn("Correo {} ({}) no entregado en el intento {}: {}",
                        email.id(), email.template(), email.attempt(), ex.getClass().getSimpleName());
            }
        }
    }
}
