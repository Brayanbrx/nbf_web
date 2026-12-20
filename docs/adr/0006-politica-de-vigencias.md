# ADR-0006 — Política de vigencias

**Estado:** Propuesta · **Fecha:** 2026-12-17 · **Implementa:** F2, F6, F7

## Contexto

Pedidos, cotizaciones, enlaces privados y tokens necesitan caducidad para limitar el riesgo y liberar solicitudes abandonadas, sin perder ventas reales ni historial.

## Decisión

| Elemento | Vigencia | Al vencer |
| --- | --- | --- |
| Cotización preliminar (carrito → API) | 15 min (en F6 no hizo falta: el servidor no la guarda) | Se recalcula en cada envío; nunca se usa como definitiva |
| Solicitud `PENDING_CONFIRMATION` | 72 h | `EXPIRED` |
| Cotización final `PENDING_ACCEPTANCE` | 24 h | `EXPIRED` o nueva revisión del vendedor |
| Pago de un pedido aceptado (`CONFIRMED`) | 48 h | Se oculta el QR; no vence solo ([ADR-0010](0010-cotizacion-y-pago.md)) |
| Enlace privado del pedido | 7 días, prorrogable por el vendedor | Acceso revocado; el pedido sigue igual |
| Verificación de correo | 24 h, un uso | Reenvío limitado |
| Restablecer contraseña | 30 min, un uso | Solicitar otro |
| Sesión | 30 min de inactividad, 8 h absoluto | Nuevo login |
| Idempotencia | 24 h para repetir la respuesta | La clave queda usada: 409, nunca otro pedido |

Reglas: la vigencia del acceso es independiente del estado del pedido. Un pedido pagado nunca expira por job. Un pedido aceptado tampoco: el vendedor decide, porque el pago puede estar en camino.

## Consecuencias

- Los plazos de pedidos, cotizaciones, pago y enlace privado se cambian en el panel desde F7 (Ajustes → Pedidos y QR). Los demás son propiedades del servidor.
- Un job programado del monolito marca vencimientos de forma idempotente y auditada (`actor_type = SYSTEM`).
