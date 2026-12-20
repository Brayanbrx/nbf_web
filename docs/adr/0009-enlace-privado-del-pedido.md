# ADR-0009 — Enlace privado del pedido

**Estado:** Aceptada (F6, el 2026-12-19) · **Fecha:** 2026-12-19

## Contexto

Quien compra sin cuenta necesita volver a su pedido. La referencia visible (`SP-7K2Q8`) se comparte por WhatsApp y es corta, así que no puede dar acceso. El plan propone un token aleatorio en la dirección, `/pedido/:token`. Escrito así, el token queda en los registros del gateway y del servidor de la tienda, y puede salir en la cabecera `Referer`.

## Decisión

- El enlace es **`/pedido#<token>`**. El navegador nunca envía a un servidor lo que va después de `#`.
- La página lo manda a la API en una cabecera: `GET /api/v1/public/orders/private` con `Authorization: Bearer <token>`. El gateway borra esa cabecera de sus registros.
- El token tiene 256 bits aleatorios. La base guarda solo su SHA-256 y su vencimiento, a los 7 días (ADR-0006). Poner el hash en `NULL` lo revoca.
- Un token equivocado, vencido o revocado recibe el mismo 404. El límite por IP cuenta solo los intentos fallidos.
- `/checkout`, `/pedido` y `/mi-cuenta/**` se dibujan en el navegador y responden con `no-store`, `no-referrer` y `noindex`.
- El mensaje de WhatsApp lleva la referencia, nunca el enlace.

## Consecuencias

- El token sigue en el historial del navegador y en la barra de direcciones: quien tenga el enlace ve el pedido. La página lo avisa.
- Sin JavaScript no se puede abrir el pedido.
- Si alguien pierde el enlace, no se puede recuperar, porque la base no lo guarda. El vendedor podrá emitir otro desde el panel (F7).
- La respuesta del registro, que incluye el token, se guarda cifrada 24 h para poder repetirla si el envío se reintenta.

## Alternativas descartadas

- **`/pedido/:token`, como en el plan:** obliga a limpiar el token en todos los registros presentes y futuros.
- **Cambiar el token por una cookie:** añade una sesión más y complica abrir dos pedidos a la vez.
- **Referencia y teléfono:** ambos datos se pueden adivinar u obtener.
