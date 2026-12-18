---
name: salud-plena-customer
description: Use when working on Salud Plena customer accounts, registration, email verification, password reset, profile, addresses, checkout mode (guest vs account) or order history. Protects guest checkout and identity isolation.
---

# Clientes y checkout

Fuentes: ADR-0004, ADR-0005 y la sección "Identidades y autenticación de clientes" del plan.

## Reglas

- Comprar como invitado siempre funciona: sin cuenta, sin correo y aunque el SMTP falle o la cuenta esté sin verificar.
- `GUEST` → `customer_id` NULL aunque haya sesión. `ACCOUNT` → ID desde la sesión verificada. El DTO nunca acepta `customer_id`.
- Identidades `ADMIN` y `CUSTOMER` separadas; un cliente jamás recibe permisos RBAC.
- Recursos ajenos → 404 uniforme; filtrar siempre por el ID de la sesión.
- Tokens de verificación (24 h) y reset (30 min) de un solo uso, guardados como hash; respuestas genéricas que no revelan si una cuenta existe.
- Nada de perfil, correo, direcciones ni historial en HTML SSR, TransferState, CDN, analítica o logs. Páginas de cuenta en CSR con `no-store` y `noindex`.
- No vincular pedidos de invitado por coincidencia de datos (fuera de V1).
- El carrito sobrevive a login, registro y verificación.
