package bo.saludplena.security;

import java.util.Optional;
import java.util.UUID;

/** Lo implementa el módulo dueño de cada tipo de identidad. */
public interface PrincipalStateLoader {

    PrincipalType type();

    /** Estado vigente, o vacío si la identidad no existe o está desactivada. */
    Optional<PrincipalState> load(UUID id);
}
