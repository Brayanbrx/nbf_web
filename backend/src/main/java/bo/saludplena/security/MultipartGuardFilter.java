package bo.saludplena.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Solo las rutas de imágenes y Excel del panel aceptan archivos. Sin este filtro, el servidor guarda
 * en disco el archivo que se envíe a cualquier ruta, también a las públicas, y un anónimo podría llenar /tmp.
 * Va antes que CSRF y compara la ruta exacta: cualquier variante se rechaza.
 */
class MultipartGuardFilter extends OncePerRequestFilter {

    private static final long MB = 1024 * 1024;
    /** Con margen para los encabezados del formulario. El tamaño exacto lo comprueba cada endpoint. */
    private static final Map<String, Long> MAX_BYTES = Map.of(
            "/api/v1/admin/media", 16 * MB,
            "/api/v1/admin/imports", 6 * MB,
            "/api/v1/admin/imports/photos", 51 * MB);

    private final SecurityProblemWriter problems;

    MultipartGuardFilter(SecurityProblemWriter problems) {
        this.problems = problems;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String contentType = request.getContentType();
        boolean multipart = contentType != null
                && StringUtils.startsWithIgnoreCase(contentType.strip(), "multipart/");
        if (multipart && !(request.getMethod().equals("POST") && MAX_BYTES.containsKey(request.getRequestURI()))) {
            problems.write(response, HttpStatus.UNSUPPORTED_MEDIA_TYPE, "UNSUPPORTED_MEDIA_TYPE",
                    "Esta dirección no acepta archivos.");
            return;
        }
        if (multipart && request.getContentLengthLong() > MAX_BYTES.get(request.getRequestURI())) {
            problems.write(response, HttpStatus.CONTENT_TOO_LARGE, "CONTENT_TOO_LARGE",
                    "El contenido enviado es demasiado grande.");
            return;
        }
        chain.doFilter(request, response);
    }
}
