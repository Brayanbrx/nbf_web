package bo.saludplena.security;

import java.util.Set;

/**
 * Estado vigente de una identidad, leído de la base en cada petición.
 *
 * @param authVersion cambia al modificar la contraseña o revocar accesos; invalida las sesiones anteriores
 * @param restricted  debe cambiar su contraseña: no recibe permisos hasta hacerlo
 * @param label       nombre de usuario del panel; {@code null} en clientes
 * @param permissions permisos efectivos (vacío para clientes)
 */
public record PrincipalState(int authVersion, boolean restricted, String label, Set<String> permissions) {
}
