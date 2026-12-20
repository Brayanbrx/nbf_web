package bo.saludplena.security;

import java.security.Principal;
import java.util.UUID;

/**
 * Identidad autenticada: tipo e ID inequívocos, nunca solo el correo.
 *
 * @param label nombre de usuario del panel para la auditoría; {@code null} en clientes (dato personal)
 */
public record SessionPrincipal(PrincipalType type, UUID id, String label) implements Principal {

    @Override
    public String getName() {
        return name(type, id);
    }

    static String name(PrincipalType type, UUID id) {
        return type + ":" + id;
    }
}
