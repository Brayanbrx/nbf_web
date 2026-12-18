package bo.saludplena.notifications;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Solo perfil {@code dev}: envía un correo de prueba al capturador SMTP local. El bean no existe en
 * staging ni producción. El destinatario es fijo y ficticio para no enviar nunca a direcciones reales.
 */
@Profile("dev")
@RestController
@RequestMapping("/api/v1/dev/mail")
@Tag(name = "Desarrollo")
class DevMailController {

    static final String TEST_RECIPIENT = "prueba@saludplena.test";
    private static final Logger log = LoggerFactory.getLogger(DevMailController.class);

    private final EmailSender emailSender;

    DevMailController(EmailSender emailSender) {
        this.emailSender = emailSender;
    }

    @PostMapping("/test")
    @Operation(summary = "Enviar correo de prueba al capturador local (solo desarrollo)")
    ResponseEntity<Void> sendTest() {
        emailSender.send(new EmailMessage(
                TEST_RECIPIENT,
                "Correo de prueba de Salud Plena",
                "Si ves este mensaje en el capturador local, el adaptador SMTP funciona."));
        log.info("Correo de prueba entregado al servidor SMTP");
        return ResponseEntity.accepted().build();
    }

    @ExceptionHandler(EmailDeliveryException.class)
    ResponseEntity<ProblemDetail> mailUnavailable(EmailDeliveryException ex) {
        log.error("Fallo al entregar el correo de prueba: {}", ex.getMessage());
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.SERVICE_UNAVAILABLE, "El servidor de correo no está disponible.");
        problem.setProperty("code", "MAIL_UNAVAILABLE");
        String traceId = bo.saludplena.shared.web.RequestIdFilter.currentRequestId();
        if (traceId != null) {
            problem.setProperty("traceId", traceId);
        }
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(problem);
    }
}
