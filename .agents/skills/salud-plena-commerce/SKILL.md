---
name: salud-plena-commerce
description: Use when working on Salud Plena catalog, cart, orders, quotes, QR payments, combos or prices. Enforces exact decimal money, server-side pricing, idempotency, snapshots and the order state machine.
---

# Comercio: catálogo, carrito, pedidos y pagos

Fuentes: `docs/BUSINESS_RULES.md`, ADR-0005/0006/0007 y la sección "Carrito, pedidos, WhatsApp y QR" del plan.

## Invariantes (no negociables)

- Dinero: `NUMERIC(12,2)` / `BigDecimal` / string decimal en JSON; `HALF_UP`; moneda `BOB`. En TypeScript, centavos enteros si hay que calcular.
- El servidor recalcula todo; nunca confía en importes del navegador. Si un precio cambió, devuelve las diferencias antes de registrar.
- Precio en Bs = precio base de la marca × tipo de cambio de la marca (materializado). Solo precio público.
- Pedido: referencia visible + token aleatorio de 256 bits (solo hash en BD), idempotencia por clave del cliente (misma clave y contenido distinto → 409).
- Snapshots inmutables de nombre, SKU, marca y precio en cada línea.
- Máquina de estados estricta; transiciones transaccionales, auditadas y con versión optimista.
- El QR solo tras `CONFIRMED`, solo desde el backend y con autorización.
- Abrir WhatsApp no cambia el estado. Si la API falla, WhatsApp como consulta **sin** referencia inventada, y el carrito se conserva.

## Pruebas mínimas

Precio adulterado, doble clic, misma clave con distinto payload, producto agotado, transición inválida, cotización antigua, QR antes de aceptar.
