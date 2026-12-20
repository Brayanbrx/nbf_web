# ADR-0010 — Cotización del vendedor y plazo de pago

**Estado:** Aceptada (2026-12-19) · **Fecha:** 2026-12-19

## Contexto

El precio de la tienda no incluye el envío, y la existencia la confirma una persona. El cliente tiene que aceptar un total concreto antes de ver el QR. El QR es fijo y no lleva importe, así que el pago se comprueba a mano en el banco.

## Decisión

- **Cada cotización es una revisión nueva.** Guarda sus productos, precios, envío, mensaje y el QR con el que se pagará. La base impide al backend modificarla; solo puede marcarla como aceptada o reemplazada.
- **El cliente acepta la revisión que está viendo.** Si el vendedor envió otra mientras tanto, la API responde 409 `QUOTE_CHANGED` y la página muestra la nueva.
- **El vendedor no escribe precios.** Elige entre los del pedido y los de hoy, ajusta cantidades y añade el envío. Un precio se cambia en el producto, con su permiso.
- **Un pedido aceptado no vence solo.** Al terminar el plazo se oculta el QR y el panel lo señala. El vendedor decide: registrar el pago si el dinero llegó, cotizar de nuevo, cancelar o marcarlo como vencido.
- **Un pedido pagado no se cancela:** se devuelve completo, con motivo. El sistema registra la devolución, no mueve dinero.
- **Enlace y cuenta usan el mismo caso de uso** para aceptar y para ver el QR.
- **Los plazos y límites se cambian en el panel** (Ajustes → Pedidos y QR). Los plazos que ya corren no cambian.
- **El vendedor puede crear otro enlace privado.** El anterior deja de abrir, y el nuevo se muestra una sola vez para enviarlo al cliente. Los pasos del vendedor y la aceptación del total solo prolongan un enlace que siga vigente.

## Consecuencias

- Sin un QR cargado no se puede cotizar (409 `QR_REQUIRED`).
- Cambiar el QR no afecta a las cotizaciones enviadas. El panel avisa qué pedidos por pagar todavía muestran el anterior.
- Los pedidos aceptados sin pago se acumulan hasta que alguien los cierra.
- Un abono parcial o de más no se puede registrar: se aclara antes con el cliente.

## Alternativas descartadas

- **Vencer solo los pedidos aceptados:** un pago hecho a última hora quedaría en un pedido vencido.
- **Permitir editar el precio en la cotización:** abre descuentos sin control ni permiso propio.
- **QR con importe generado por pedido:** exige un acuerdo con el banco.
