/**
 * Autenticación, sesiones, CSRF y autorización por permisos (F2).
 *
 * <p>No depende de los módulos {@code users} ni {@code customers}: ambos implementan
 * {@link bo.saludplena.security.PrincipalStateLoader} para que cada petición compruebe el estado vigente.
 */
package bo.saludplena.security;
