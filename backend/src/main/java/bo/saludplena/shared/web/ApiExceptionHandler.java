package bo.saludplena.shared.web;

import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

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
            // El texto del framework está en inglés y puede llevar detalles internos.
            problem.setDetail(ex instanceof MethodArgumentNotValidException
                    ? "Revisa los datos ingresados." : detailFor(statusCode));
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

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ProblemDetail> handleApi(ApiException ex) {
        ProblemDetail problem = problem(ex.status(), ex.code(), ex.getMessage());
        if (!ex.fieldErrors().isEmpty()) {
            problem.setProperty("fieldErrors", ex.fieldErrors());
        }
        return ResponseEntity.status(ex.status()).body(problem);
    }

    /** {@code @PreAuthorize} denegado: hay sesión (las rutas privadas ya la exigen) pero falta el permiso. */
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ProblemDetail> handleAccessDenied(AccessDeniedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(problem(HttpStatus.FORBIDDEN, "FORBIDDEN", "No tienes permiso para realizar esta acción."));
    }

    @ExceptionHandler(OptimisticLockingFailureException.class)
    public ResponseEntity<ProblemDetail> handleStale(OptimisticLockingFailureException ex) {
        return handleApi(ApiException.staleVersion());
    }

    /** Última barrera ante carreras entre peticiones (únicos, claves foráneas). Sin detalles de la base. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ProblemDetail> handleIntegrity(DataIntegrityViolationException ex) {
        log.warn("Conflicto de integridad: {}", ex.getClass().getSimpleName());
        return handleApi(ApiException.conflict("CONFLICT", "Los datos entran en conflicto con otros ya guardados."));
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

    /** Problem Details con las propiedades acordadas; también lo usan los filtros de seguridad. */
    public static ProblemDetail problem(HttpStatus status, String code, String detail) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setProperty("code", code);
        enrich(problem, status);
        return problem;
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

    private static String detailFor(HttpStatusCode status) {
        return switch (status.value()) {
            case 400 -> "La solicitud no tiene el formato esperado.";
            case 404 -> "El recurso solicitado no existe.";
            case 405 -> "Esta operación no está permitida.";
            case 413 -> "El contenido enviado es demasiado grande.";
            case 415 -> "El tipo de contenido enviado no está permitido.";
            default -> "No se pudo completar la solicitud.";
        };
    }

    private static String codeFor(HttpStatusCode status) {
        HttpStatus resolved = HttpStatus.resolve(status.value());
        return resolved != null ? resolved.name() : "HTTP_" + status.value();
    }
}
