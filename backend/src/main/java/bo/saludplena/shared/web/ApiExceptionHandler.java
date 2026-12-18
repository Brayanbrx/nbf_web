package bo.saludplena.shared.web;

import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * Convierte todos los errores en {@code application/problem+json} (RFC 9457) con las propiedades
 * acordadas: {@code code}, {@code detail}, {@code fieldErrors} (si aplica) y {@code traceId}.
 * Nunca devuelve trazas de pila.
 */
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @Override
    protected ResponseEntity<Object> handleExceptionInternal(
            Exception ex, Object body, HttpHeaders headers, HttpStatusCode statusCode, WebRequest request) {
        ResponseEntity<Object> response = super.handleExceptionInternal(ex, body, headers, statusCode, request);
        if (response != null && response.getBody() instanceof ProblemDetail problem) {
            if (ex instanceof NoResourceFoundException) {
                // Sin detalles internos del framework (rutas de recursos estáticos).
                problem.setDetail("El recurso solicitado no existe.");
            }
            enrich(problem, statusCode);
            if (ex instanceof MethodArgumentNotValidException invalid) {
                List<Map<String, String>> fieldErrors = invalid.getBindingResult().getFieldErrors().stream()
                        .map(e -> Map.of(
                                "field", e.getField(),
                                "message", e.getDefaultMessage() == null ? "Valor no válido" : e.getDefaultMessage()))
                        .toList();
                problem.setProperty("code", "VALIDATION_ERROR");
                problem.setProperty("fieldErrors", fieldErrors);
            }
        }
        return response;
    }

    /** Cualquier error no previsto: 500 genérico, detalle solo en el log con el mismo traceId. */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<ProblemDetail> handleUnexpected(Exception ex) {
        log.error("Error no controlado", ex);
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.INTERNAL_SERVER_ERROR, "Ocurrió un error interno. Intenta nuevamente.");
        enrich(problem, HttpStatus.INTERNAL_SERVER_ERROR);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(problem);
    }

    private static void enrich(ProblemDetail problem, HttpStatusCode status) {
        if (problem.getProperties() == null || !problem.getProperties().containsKey("code")) {
            problem.setProperty("code", codeFor(status));
        }
        String traceId = RequestIdFilter.currentRequestId();
        if (traceId != null) {
            problem.setProperty("traceId", traceId);
        }
    }

    private static String codeFor(HttpStatusCode status) {
        HttpStatus resolved = HttpStatus.resolve(status.value());
        return resolved != null ? resolved.name() : "HTTP_" + status.value();
    }
}
