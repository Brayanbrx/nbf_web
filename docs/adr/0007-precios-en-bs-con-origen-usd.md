# ADR-0007 — Precio base en la moneda de la marca y tipo de cambio por marca

**Estado:** Aceptada en lo funcional (requisito confirmado por el responsable el 2026-12-17). Detalles técnicos a revisar en F3/F4. · **Implementa:** F3 (marca), F4 (productos y recálculo), F8 (importador)

## Contexto

ForeverGreen publica su lista en USD con un tipo de cambio de 9,80 Bs/USD que puede cambiar. El responsable requiere poder **modificar desde el panel, cuando sea necesario, tanto los precios como el tipo de cambio de cada marca**. Otras marcas futuras pueden tener precios directamente en Bs o con otro tipo de cambio. La tienda, el carrito, las cotizaciones, los pedidos y el QR operan en Bs.

## Decisión

### Modelo

- `brands` incorpora `price_currency` (`BOB` o `USD`), `exchange_rate NUMERIC(12,4)` (1,0000 si la marca usa BOB) y `exchange_rate_updated_at`.
- `products` incorpora `base_price NUMERIC(12,2)` en la moneda de su marca. El campo `price` en Bs (`NUMERIC(12,2)`, `currency = 'BOB'`) se **materializa**: `price = round(base_price × exchange_rate, 2, HALF_UP)`. Lo calcula únicamente el servidor.
- Tabla `brand_exchange_rate_history` (brand_id, old_rate, new_rate, changed_by, reason, created_at, products_affected) además del registro en `audit_logs`.

### Operaciones en el panel

1. **Editar el precio de un producto:** se introduce el precio base en la moneda de la marca (USD para ForeverGreen) y el panel muestra al momento el precio en Bs resultante. Requiere `products.price.update`.
2. **Cambiar el tipo de cambio de una marca:** pantalla de la marca → nuevo tipo de cambio → **vista previa** con cada producto afectado (precio en Bs actual → nuevo) → confirmación. Una sola transacción recalcula `price` de todos los productos de la marca, incrementa su versión, guarda el historial y la auditoría, e invalida la caché pública. Requiere el permiso nuevo `brands.pricing.update`.
3. **Protección contra errores de tipeo:** el tipo de cambio debe ser > 0 y con 4 decimales como máximo; si varía más de un 20 % respecto al vigente, se pide una confirmación adicional (evita escribir 98,0 en lugar de 9,80).

### Efecto sobre pedidos

- La tienda y la cotización preliminar siempre usan el precio vigente en Bs.
- Los pedidos ya registrados conservan su snapshot en Bs. Las cotizaciones aceptadas o pagadas **nunca** cambian.
- Si al cambiar el tipo de cambio hay pedidos en `PENDING_CONFIRMATION` o `PENDING_ACCEPTANCE` de esa marca, la vista previa los lista. El vendedor decide si emite una nueva revisión de cotización; el sistema no la cambia solo.

### Importación desde Excel

La columna de precio se interpreta en la moneda de la marca; la vista previa muestra el precio en Bs calculado con el tipo de cambio vigente. El tipo de cambio **no** se cambia desde el Excel, solo desde la pantalla de la marca. La exportación incluye precio base y precio en Bs.

## Consecuencias

- Un cambio de tipo de cambio actualiza todo el catálogo de la marca en un paso, con vista previa y auditoría, sin exportar ni reimportar.
- Una sola moneda (Bs) en todo el flujo comercial: el catálogo público no hace conversiones al leer.
- Coste estimado adicional: +4–6 h repartidas entre F3 y F4.
- Cambiar la moneda base de una marca (p. ej. de USD a BOB) es una operación excepcional, no prevista en la interfaz de V1.

## Alternativas descartadas

- **Solo precio en Bs y reimportar el Excel** (versión anterior de esta ADR): no cumple el requisito de cambiar el tipo de cambio desde el panel.
- **Calcular los Bs al mostrar, sin materializar:** cada lectura dependería del ajuste, complica índices, filtros por rango de precio y la caché SSR.
- **Un tipo de cambio global del sitio:** las marcas pueden tener monedas o tipos distintos.
