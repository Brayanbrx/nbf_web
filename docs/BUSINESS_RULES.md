# Reglas de negocio

Reglas vinculantes extraídas del [Plan v4.0](../Plan%20Salud%20Plena%20v4.0.md) y de las decisiones de F0 ([F00.md](phases/F00.md)). Si una regla cambia, se actualiza aquí y en una ADR. No duplica el plan: remite a sus secciones.

## Principios

1. **Un solo comercio, varias marcas.** No es multitenant ni marketplace: una operación, una base, un carrito, un flujo de pedidos.
2. **Comprar no exige cuenta.** Invitado por defecto; la cuenta es opcional y comparte el mismo núcleo de pedidos (ADR-0005).
3. **La web registra, WhatsApp cierra.** Abrir WhatsApp o mostrar el QR no cambia el estado de un pedido. El pago se verifica a mano.

## Dinero y precios

- Moneda de venta: **BOB (Bs)**. Persistencia `NUMERIC(12,2)`, Java `BigDecimal`, API como string decimal. Prohibido `double`/`float` (prueba automática).
- La API es la única fuente de verdad de precios, subtotales, envío y total; nunca acepta importes calculados por el cliente.
- **Precio base por marca y tipo de cambio** (ADR-0007, D-18): cada producto guarda su precio en la moneda de su marca; el servidor calcula `price = round(base_price × exchange_rate, 2, HALF_UP)`. El tipo de cambio se edita por marca en el panel, con vista previa, confirmación, auditoría y aviso si varía más del 20 %.
- **Solo precio público** en la tienda (D-19). Sin precios por tipo de cliente, puntos ni precios de inscripción en V1.
- Los pedidos guardan snapshots de precios y nombres; cambiar precios o tipo de cambio nunca altera pedidos registrados ni cotizaciones aceptadas o pagadas.

## Catálogo

- Publicación (`DRAFT`, `PUBLISHED`, `ARCHIVED`) independiente de disponibilidad (`AVAILABLE`, `ON_REQUEST`, `OUT_OF_STOCK`).
- `OUT_OF_STOCK` bloquea el pedido de ese producto; `ON_REQUEST` permite solicitar confirmación.
- Un producto con pedidos no se borra: se archiva.
- Identidad: `UNIQUE(brand_id, sku)` y slug global único; cambiar slug crea redirección 301.

## Pedidos (resumen; detalle en el plan, sección "Carrito, pedidos, WhatsApp y QR")

- Estados: `PENDING_CONFIRMATION → PENDING_ACCEPTANCE → CONFIRMED → PAID → SHIPPED → DELIVERED`, más `CANCELLED`, `EXPIRED`, `REFUNDED`. Cualquier otra transición es 409.
- El QR solo se entrega tras aceptar la cotización vigente (`CONFIRMED`) y solo lo sirve el backend con autorización.
- Idempotencia por clave del cliente; token privado de 256 bits guardado como hash.
- Vigencias propuestas en ADR-0006 (configurables).

## Primera marca

ForeverGreen (D-10): moneda base USD, tipo de cambio inicial 9,80; solo presentaciones de 1 sobre con precio público (D-60). Ver [catalog/forevergreen](catalog/forevergreen/README.md).
