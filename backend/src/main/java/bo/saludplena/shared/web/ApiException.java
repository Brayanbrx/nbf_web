package bo.saludplena.shared.web;

import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;

/** Error de negocio con código estable; {@link ApiExceptionHandler} lo convierte en Problem Details. */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String code;
    private final transient List<Map<String, String>> fieldErrors;

    public ApiException(HttpStatus status, String code, String detail) {
        this(status, code, detail, List.of());
    }

    public ApiException(HttpStatus status, String code, String detail, List<Map<String, String>> fieldErrors) {
        super(detail);
        this.status = status;
        this.code = code;
        this.fieldErrors = fieldErrors;
    }

    public static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "El recurso solicitado no existe.");
    }

    public static ApiException conflict(String code, String detail) {
        return new ApiException(HttpStatus.CONFLICT, code, detail);
    }

    public static ApiException forbidden(String code, String detail) {
        return new ApiException(HttpStatus.FORBIDDEN, code, detail);
    }

    /** Error de validación de un campo concreto, con el mismo formato que Bean Validation. */
    public static ApiException invalidField(String field, String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "Revisa los datos ingresados.",
                List.of(Map.of("field", field, "message", message)));
    }

    /** El recurso cambió desde que se leyó (control optimista de versiones). */
    public static ApiException staleVersion() {
        return conflict("STALE_VERSION", "Otra persona modificó estos datos. Recarga y vuelve a intentarlo.");
    }

    public HttpStatus status() {
        return status;
    }

    public String code() {
        return code;
    }

    public List<Map<String, String>> fieldErrors() {
        return fieldErrors;
    }
}
