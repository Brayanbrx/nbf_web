# ADR-0006 — Política de vigencias

**Estado:** Propuesta · **Fecha:** 2026-12-17 · **Implementa:** F2, F6, F7

## Contexto

Pedidos, cotizaciones, enlaces privados y tokens necesitan caducidad para limitar el riesgo y liberar solicitudes abandonadas, sin perder ventas reales ni historial.

## Decisión

| Elemento | Vigencia | Al vencer |
| --- | --- | --- |
| Cotización preliminar (carrito → API) | 15 min | Se recalcula; nunca se usa como definitiva |
| Solicitud `PENDING_CONFIRMATION` | 72 h | `EXPIRED` |
| Cotización final `PENDING_ACCEPTANCE` | 24 h | `EXPIRED` o nueva revisión del vendedor |
| Enlace privado del pedido | 7 días, prorrogable por el vendedor | Acceso revocado; el pedido sigue igual |
| Verificación de correo | 24 h, un uso | Reenvío limitado |
| Restablecer contraseña | 30 min, un uso | Solicitar otro |
| Sesión | 30 min de inactividad, 8 h absoluto | Nuevo login |
| Idempotencia | TTL corto (propuesta 24 h) | Nueva clave |

Reglas: la vigencia del acceso es independiente del estado del pedido. Un pedido pagado nunca expira por job. Si hay una verificación de pago en curso, no se vence automáticamente.

## Consecuencias

- Todos los valores son configurables por propiedades, no constantes en el código.
- Un job programado del monolito marca vencimientos de forma idempotente y auditada (`actor_type = SYSTEM`).
