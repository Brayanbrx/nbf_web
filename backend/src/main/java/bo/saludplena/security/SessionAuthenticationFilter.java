package bo.saludplena.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Autentica cada petición a partir de la sesión, comprobando en la base que la identidad sigue activa,
 * que su {@code auth_version} no cambió y que no venció el límite absoluto. Por eso desactivar, cambiar
 * la contraseña, el rol o los permisos surte efecto en la siguiente petición.
 */
class SessionAuthenticationFilter extends OncePerRequestFilter {

    private final Map<PrincipalType, PrincipalStateLoader> loaders;
    private final Duration absoluteTimeout;

    SessionAuthenticationFilter(Map<PrincipalType, PrincipalStateLoader> loaders, Duration absoluteTimeout) {
        this.loaders = loaders;
        this.absoluteTimeout = absoluteTimeout;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        HttpSession session = request.getSession(false);
        if (session != null && session.getAttribute(SessionManager.ID) != null) {
            Optional<Authentication> authentication = authenticate(session);
            if (authentication.isPresent()) {
                SecurityContext context = SecurityContextHolder.createEmptyContext();
                context.setAuthentication(authentication.get());
                SecurityContextHolder.setContext(context);
            } else {
                session.invalidate();
            }
        }
        chain.doFilter(request, response);
    }

    private Optional<Authentication> authenticate(HttpSession session) {
        PrincipalType type = PrincipalType.valueOf((String) session.getAttribute(SessionManager.TYPE));
        UUID id = UUID.fromString((String) session.getAttribute(SessionManager.ID));
        int version = Integer.parseInt((String) session.getAttribute(SessionManager.AUTH_VERSION));
        Instant since = Instant.parse((String) session.getAttribute(SessionManager.AUTHENTICATED_AT));
        if (since.plus(absoluteTimeout).isBefore(Instant.now())) {
            return Optional.empty();
        }
        return loaders.get(type).load(id)
                .filter(state -> state.authVersion() == version)
                .map(state -> new UsernamePasswordAuthenticationToken(
                        new SessionPrincipal(type, id, state.label()), null, authorities(type, state)));
    }

    private static List<GrantedAuthority> authorities(PrincipalType type, PrincipalState state) {
        List<GrantedAuthority> authorities = new ArrayList<>();
        if (state.restricted()) {
            authorities.add(new SimpleGrantedAuthority("ROLE_" + type + "_RESTRICTED"));
            return authorities;
        }
        authorities.add(new SimpleGrantedAuthority("ROLE_" + type));
        if (type == PrincipalType.ADMIN) {
            state.permissions().forEach(code -> authorities.add(new SimpleGrantedAuthority(code)));
        }
        return authorities;
    }
}
