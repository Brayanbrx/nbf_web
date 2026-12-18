# ADR-0005 — Compra como invitado por defecto y cuenta opcional

**Estado:** Propuesta (recoge la regla innegociable del plan v4.0) · **Fecha:** 2026-12-17 · **Implementa:** F2, F6, F7

## Contexto

La venta se cierra por WhatsApp y el pago por QR es manual. Exigir cuenta reduciría conversiones; algunos clientes sí quieren historial y direcciones.

## Decisión

- Cualquier visitante navega, ve precios, usa el carrito, registra pedidos, acepta la cotización y paga por QR **sin cuenta**. En `/checkout`, "Continuar como invitado" es la acción destacada.
- Al invitado no se le exige correo; la ciudad es obligatoria y el contacto se pide cuando hace falta para atender.
- Modalidad `GUEST` → `customer_id` NULL aunque haya sesión. Modalidad `ACCOUNT` → ID desde la sesión verificada. El DTO nunca acepta `customer_id`.
- Los accesos por token y por titularidad usan rutas distintas que delegan en el **mismo caso de uso**.
- Sin vinculación retroactiva de pedidos de invitado en V1; sin cuentas creadas automáticamente tras una venta.
- Fallos de correo, cuentas sin verificar o login fallido nunca bloquean la compra como invitado.

## Consecuencias

- El pedido guarda snapshots de contacto, ciudad y dirección: editar el perfil no altera pedidos pasados.
- El historial del cliente sigue disponible aunque expire el enlace privado del pedido.

## Alternativas descartadas

- Registro obligatorio; cuentas implícitas creadas desde el checkout; vinculación por coincidencia de teléfono o correo.
