package bo.saludplena.security;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

/** Identidad de la petición en curso. El ID sale siempre de la sesión, nunca de los datos enviados. */
public final class CurrentPrincipal {

    private CurrentPrincipal() {
    }

    public static Optional<SessionPrincipal> get() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.getPrincipal() instanceof SessionPrincipal principal
                ? Optional.of(principal)
                : Optional.empty();
    }

    public static UUID requireId(PrincipalType type) {
        return get().filter(p -> p.type() == type)
                .map(SessionPrincipal::id)
                .orElseThrow(() -> new AccessDeniedException("Se requiere una identidad " + type));
    }

    /** Permisos efectivos del usuario del panel (sin los roles técnicos). */
    public static Set<String> permissions() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication == null ? Set.of() : authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .filter(authority -> authority != null && !authority.startsWith("ROLE_"))
                .collect(Collectors.toUnmodifiableSet());
    }
}
