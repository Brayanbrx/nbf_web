---
name: salud-plena-brand
description: Use when adding or editing a brand in Salud Plena (theme, landing, colors, typography, featured products, exchange rate) or the Salud Plena institutional identity. Ensures themes stay configuration and never fork the commerce core.
---

# Marcas e identidad visual

Fuentes: `docs/DESIGN_SYSTEM.md`, `docs/BUSINESS_RULES.md`, sección "Marcas con estilo propio" del plan y ADR-0007.

## Reglas

- El tema cambia el **aspecto**, nunca precios, carrito, búsqueda ni pedidos. No se crea una app Angular por marca.
- Tokens como variables CSS `--sp-*`; Tailwind lee variables (`@theme inline`). Una marca sobrescribe variables en su contenedor; los valores se validan, no se acepta CSS arbitrario.
- El tema se resuelve también en SSR (sin parpadeo). Con varias marcas filtradas o ninguna, vuelve la identidad de Salud Plena.
- El primario de una marca no puede parecerse al azul `#0053A6` (ΔE2000 ≥ 10) y su texto debe tener contraste ≥ 4,5:1 sobre su fondo.
- Moneda base y tipo de cambio son por marca; cambiar el tipo de cambio recalcula los precios en Bs con vista previa, confirmación y auditoría.
- Una landing a medida es un componente cargado con lazy loading solo en su ruta.

## Primera marca

ForeverGreen: `docs/catalog/forevergreen/README.md`. Antes de publicar su landing, confirmar la política de distribuidor (D-63).
