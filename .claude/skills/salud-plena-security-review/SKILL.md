---
name: salud-plena-security-review
description: Use before closing any Salud Plena phase or when touching authentication, sessions, CSRF, RBAC permissions, customer ownership, file uploads, private order access, secrets or Docker exposure. Produces a checklist-driven review with concrete findings.
---

# Revisión de seguridad

Revisa el diff de la fase contra esta lista y reporta hallazgos concretos (archivo, línea, escenario de fallo). No declares "seguro" sin haber comprobado cada punto aplicable.

## Lista

- **Exposición:** solo el gateway publica puertos; Actuator, Swagger, Adminer, base y Mailpit no son alcanzables desde fuera.
- **Secretos:** nada en Git, imágenes, logs ni respuestas; Docker secrets o archivos del servidor.
- **Base:** el backend usa el usuario DML; DDL solo en el job `migration`.
- **Sesiones y CSRF** (F2+): cookies `HttpOnly`, `Secure`, `SameSite=Lax`, host-only; CSRF en mutaciones; rotación de sesión al autenticar.
- **Autorización:** denegada por defecto; cada endpoint con permiso conocido; pruebas 401/403/éxito; sin escalamiento; último admin protegido.
- **Ownership:** recursos de cliente filtrados por la sesión; IDOR → 404.
- **Pedidos privados:** token en hash, sin logs ni analítica; `no-store`, `no-referrer`, `noindex`.
- **Archivos:** tipo real, tamaño, dimensiones, nombres aleatorios, EXIF fuera; originales y QR fuera del árbol público.
- **Entrada:** DTO validados, sin mass assignment, consultas parametrizadas; Excel protegido contra fórmulas y ZIP bombs.
- **Logs:** request ID sí; datos personales, tokens, cookies y URLs privadas no.
- **SSR:** `allowedHosts` configurado; nada privado en TransferState.
