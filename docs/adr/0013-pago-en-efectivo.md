# ADR-0013 — Pago en efectivo

**Estado:** Aceptada (2026-12-20, pedido del responsable) · **Fecha:** 2026-12-20

## Contexto

La [ADR-0010](0010-cotizacion-y-pago.md) solo preveía cobrar con el QR y comprobar el abono en el banco. El responsable pidió aceptar también efectivo.

## Decisión

- **Los estados del pedido no cambian.** Después de aceptar el total, el cliente ve las dos formas de pago. Para el efectivo escribe por WhatsApp y acuerda dónde y cuándo.
- **La elección del cliente no se guarda.** Quien registra el pago indica cómo se recibió: `BANK` (QR o transferencia) o `CASH`. No hay opción por defecto.
- **El efectivo se registra cuando ya se recibió,** por el total exacto y con el mismo permiso, `payments.verify`. No lleva número de operación: lo impiden el servidor y la base.
- **La devolución también indica el medio,** que puede ser distinto al del pago.
- **Se configura en Ajustes → Pedidos y pagos:** aceptar o no efectivo y las condiciones que lee el cliente. Desactivarlo lo oculta en la tienda, pero no impide registrar uno ya acordado.

## Consecuencias

- V17 es aditiva. Los pagos anteriores quedan como `BANK`. La versión anterior del servidor funciona con este esquema, pero registraría todo como `BANK`.
- `method` es obligatorio en `payments/verify` y `payments/refund`: el panel y el servidor se despliegan juntos.
- Un pedido sin pagar no puede pasar a «En camino». Si se cobra al entregar, sigue en «Por cobrar» y en ese momento se registran el pago, el envío y la entrega.
- El QR sigue siendo obligatorio para cotizar.

## Alternativas descartadas

- **Estado «pago contra entrega»:** permitiría enviar pedidos sin cobrar y exige reglas para los que no se pagan. Nadie lo pidió.
- **Que el cliente elija el medio en la web:** la elección no compromete a nada y habría que poder cambiarla.
