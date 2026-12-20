# ADR-0004 — Dos tipos de identidad con sesiones de servidor

**Estado:** Aceptada (2026-12-19), implementada en F2 · **Fecha:** 2026-12-17

## Contexto

El sistema tiene personal administrativo (RBAC dinámico) y clientes opcionales (dueños de sus datos). Deben quedar aislados: un cliente jamás obtiene permisos administrativos.

## Decisión

- Identidades `ADMIN` (tabla `users`, un rol por usuario) y `CUSTOMER` (tabla `customers`, sin rol). Cada principal lleva tipo e ID; nunca se identifica solo por correo.
- Spring Security con sesiones persistidas en PostgreSQL (Spring Session JDBC). Cookie de sesión `HttpOnly`, `Secure`, `SameSite=Lax`, host-only. CSRF con cookie `XSRF-TOKEN` y cabecera `X-XSRF-TOKEN`.
- **Una identidad autenticada por navegador** en V1: cambiar de identidad cierra y recrea la sesión. Si más adelante se necesita coexistencia admin/cliente en el mismo navegador, se diseña con otra ADR.
- Inactividad 30 min, máximo absoluto 8 h, rotación del ID de sesión al autenticar, `auth_version` para revocar en la siguiente petición.
- Contraseñas con `DelegatingPasswordEncoder` (Argon2id o BCrypt sin truncado silencioso; con BCrypt, validar que la longitud en bytes no supere 72 o aplicar pre-hash documentado).

## Implementación (F2)

- Cookie `__Host-SESSION`. En la sesión solo hay cadenas: tipo, ID, `auth_version` y hora de acceso. Estado, rol y permisos se leen de la base en cada petición.
- Contraseñas con BCrypt (coste 12) sobre un pre-hash SHA-384, identificadas como `{bcrypt-sha384}`: ninguna contraseña se trunca y el algoritmo se puede cambiar después.
- El módulo `security` no conoce a `users` ni a `customers`: cada uno aporta su `PrincipalStateLoader`.
- Los enlaces de correo llevan el token en el fragmento (`#token=`), que el navegador no envía al servidor. En la base solo queda su hash SHA-256.

## Consecuencias

- Un administrador que también compra debe usar otra ventana privada o cerrar sesión. Aceptable para V1.
- La revocación inmediata exige comprobar `auth_version` por petición (coste bajo, una consulta indexada o caché corta).

## Alternativas descartadas

- JWT en `localStorage`; una misma tabla para personal y clientes con un rol "cliente".
