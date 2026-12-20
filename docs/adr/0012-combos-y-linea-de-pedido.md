# ADR-0012 — Combos y línea de pedido

**Estado:** Aceptada (2026-12-19) · **Fecha:** 2026-12-19

## Contexto

Un combo reúne productos de una o varias marcas y se vende como una sola línea. Los pedidos de V1 exigían que cada línea fuera de un producto y de una marca. Un combo se puede editar después de vendido, y el pedido tiene que conservar lo que se vendió.

## Decisión

- **Módulo propio, `bundles`.** Lee productos con `ProductDirectory` y `orders` lo consulta. Un combo no pertenece a una marca: cada componente conserva la suya.
- **La línea de un pedido es de un producto o de un combo, nunca de ambos.** Lo exige la base. En la API, cada línea lleva `product` o `bundle`; las peticiones de V1 siguen siendo válidas.
- **El pedido copia la composición** en `order_item_components`: producto, marca, código y cantidad por combo. El backend no puede modificarla ni borrarla.
- **Dos formas de precio.** *Suma*: se calcula al consultarlo, así que sigue a los productos y al tipo de cambio. *Fijo*: un importe en bolivianos que solo cambia quien tiene `bundles.price.update`.
- **La disponibilidad sale de los componentes.** Si uno está agotado, el combo también. Si uno es a pedido, el combo es a pedido.
- **Si un componente deja de ser público, el combo se oculta completo.** No se vende incompleto.
- **Si el combo cambió después del pedido, el vendedor cotiza con el precio del pedido.** El de hoy corresponde a otro contenido, así que no se ofrece.

## Consecuencias

- La migración V12 solo añade tablas y relaja columnas. Los pedidos de V1 no se tocan.
- La versión anterior del backend funciona con el esquema nuevo mientras no haya pedidos con combos, porque no sabe leer una línea sin producto. Después de vender el primero, se corrige hacia adelante o se restaura un respaldo.
- Retirar un producto o una marca puede ocultar combos.
- Un combo sin precio fijo puede cambiar de precio cada vez que cambia el tipo de cambio.

## Alternativas descartadas

- **Tratar el combo como un producto más:** obligaría a asignarle una marca, un precio base y un tipo de cambio que no tiene.
- **Añadir sus productos como líneas sueltas:** se pierde el precio del combo y no se ve qué se vendió junto.
- **Leer la composición actual al mostrar un pedido:** editar el combo cambiaría pedidos ya vendidos.
- **Combos dentro de combos:** complican el precio y la disponibilidad sin que nadie los haya pedido.
