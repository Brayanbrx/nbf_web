package bo.saludplena.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.time.Instant;
import java.util.UUID;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.stereotype.Component;

/**
 * Abre y cierra sesiones de servidor. En la sesión solo se guardan cadenas (tipo, ID, versión y hora);
 * los permisos se leen de la base en cada petición.
 */
@Component
public class SessionManager {

    static final String TYPE = "sp.principalType";
    static final String ID = "sp.principalId";
    static final String AUTH_VERSION = "sp.authVersion";
    static final String AUTHENTICATED_AT = "sp.authenticatedAt";

    private final CsrfTokenRepository csrfTokens;

    SessionManager(CsrfTokenRepository csrfTokens) {
        this.csrfTokens = csrfTokens;
    }

    /**
     * Descarta cualquier sesión previa (evita la fijación de sesión y el cambio de identidad sin cierre),
     * crea una nueva y renueva el token CSRF.
     */
    public void open(HttpServletRequest request, HttpServletResponse response,
            PrincipalType type, UUID id, int authVersion) {
        invalidate(request);
        HttpSession session = request.getSession(true);
        session.setAttribute(TYPE, type.name());
        session.setAttribute(ID, id.toString());
        session.setAttribute(AUTH_VERSION, Integer.toString(authVersion));
        session.setAttribute(AUTHENTICATED_AT, Instant.now().toString());
        session.setAttribute(FindByIndexNameSessionRepository.PRINCIPAL_NAME_INDEX_NAME,
                SessionPrincipal.name(type, id));
        renewCsrf(request, response);
    }

    public void close(HttpServletRequest request, HttpServletResponse response) {
        invalidate(request);
        renewCsrf(request, response);
    }

    private static void invalidate(HttpServletRequest request) {
        HttpSession current = request.getSession(false);
        if (current != null) {
            current.invalidate();
        }
    }

    private void renewCsrf(HttpServletRequest request, HttpServletResponse response) {
        csrfTokens.saveToken(csrfTokens.generateToken(request), request, response);
    }
}
