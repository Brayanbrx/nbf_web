# ForeverGreen (New Gen) — primera marca

**Estado:** confirmada como primera marca (D-10) el 2026-12-17. Desde el 2026-12-19, la marca y sus 3 productos están cargados como **borrador** en desarrollo ([F11](../../phases/F11.md)). Para publicarla faltan el logo, las fotos, los textos y la autorización (D-63).

**Decisiones del responsable (2026-12-17):** la tienda muestra **solo el precio público**; la lista de agosto 2026 y el tipo de cambio 9,80 están **vigentes**; los precios y el tipo de cambio de la marca deben poder **modificarse desde el panel** cuando sea necesario ([ADR-0007](../../adr/0007-precios-en-bs-con-origen-usd.md)).

**Configuración inicial de la marca:** moneda base `USD`, tipo de cambio `9,8000`. Se publican solo las presentaciones de 1 sobre (D-60): PowerStrips US$ 85,00 → Bs 833,00; FrequenSeaPRO US$ 95,00 → Bs 931,00; AIM US$ 95,00 → Bs 931,00.

- Empresa: ForeverGreen, multinivel (MLM) de Estados Unidos. Línea "New Gen".
- Fuente: [lista de precios Bolivia, agosto 2026](fuentes/lista-precios-bolivia-2026-08.jpg) — "Modelo Xpress".
- Moneda de la lista: **USD**. Tipo de cambio indicado: **9,80 Bs/USD, "temporalmente"**.
- "No incluye delivery": coincide con el plan, el envío se acuerda por WhatsApp en la cotización final.

## Transcripción de la lista (USD)

| Línea | Producto | Contenido por sobre | QV/CV | Precio miembro | Precio inscripción | Bono inscripción | Precio público |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Bandas de Poder | PowerStrips 1 sobre | 15 bandas | 50 | 64,78 | 79,78 | 15,00 | **85,00** |
| Bandas de Poder | PowerStrips 2 sobres | 15 bandas | 75 | 108,78 | 134,78 | 25,00 | — |
| Bandas de Poder | PowerStrips 4 sobres | 15 bandas | 100 | 178,78 | 222,78 | 40,00 | — |
| Tecnología TransArmor | FrequenSeaPRO 1 sobre | 28 tomas | 50 | 75,21 | 92,73 | 15,00 | **95,00** |
| Tecnología TransArmor | FrequenSeaPRO 2 sobres | 28 tomas | 75 | 126,06 | 156,57 | 30,00 | — |
| Tecnología TransArmor | FrequenSeaPRO 4 sobres | 28 tomas | 100 | 208,55 | 267,31 | 45,00 | — |
| Suplementos | AIM 1 sobre | 4 blísteres de 56 cápsulas (literal de la lista) | 50 | 75,21 | 92,73 | 15,00 | **95,00** |
| Suplementos | AIM 2 sobres | ídem | 75 | 126,06 | 156,57 | 30,00 | — |
| Suplementos | AIM 4 sobres | ídem | 100 | 208,55 | 267,31 | 45,00 | — |

## Conversión a bolivianos (9,80 Bs/USD, redondeo HALF_UP a 2 decimales)

| Producto | Precio público | Precio miembro (referencia interna) |
| --- | ---: | ---: |
| PowerStrips 1 sobre | **Bs 833,00** | Bs 634,84 |
| PowerStrips 2 sobres | — | Bs 1.066,04 |
| PowerStrips 4 sobres | — | Bs 1.752,04 |
| FrequenSeaPRO 1 sobre | **Bs 931,00** | Bs 737,06 |
| FrequenSeaPRO 2 sobres | — | Bs 1.235,39 |
| FrequenSeaPRO 4 sobres | — | Bs 2.043,79 |
| AIM 1 sobre | **Bs 931,00** | Bs 737,06 |
| AIM 2 sobres | — | Bs 1.235,39 |
| AIM 4 sobres | — | Bs 2.043,79 |

Cálculo exacto con `Decimal`. En la aplicación, el precio en Bs lo calcula el servidor a partir del precio base y del tipo de cambio de la marca, ambos editables en el panel. El precio miembro **no se publica ni se carga** (D-19); figura aquí solo como referencia de la lista.

## Observaciones

1. **Solo las presentaciones de 1 sobre tienen precio público.** Las de 2 y 4 sobres solo tienen precio de miembro y de inscripción (D-19, D-60).
2. El plan V1 tiene **un único precio por producto** y no contempla precios por tipo de cliente, puntos QV/CV ni inscripción de distribuidores. Mostrar el precio de miembro a clientes registrados sería un cambio de alcance (D-61).
3. "Precio inscripción − precio miembro" coincide con el bono solo en PowerStrips 1 sobre (15,00). En el resto difiere (p. ej. FrequenSeaPRO 4: 58,76 vs 45,00). No afecta a la tienda si estos campos no se publican; se anota por si se usan en el futuro.
4. La lista es de **agosto de 2026**; confirmar que sigue vigente en diciembre (D-62).
5. Son **3 productos** (9 presentaciones). El plan apuntaba a 10–20 productos para F4.05; confirmar si se venderán más productos de ForeverGreen (D-11).
6. No se usarán como fixtures de pruebas: el plan exige fixtures sin datos reales. Estos datos solo alimentan la carga real en F4.05 / F8.

## Propuesta de mapeo al catálogo (a confirmar)

| Producto | Código propuesto | Categoría global | Presentación | Objetivo de bienestar |
| --- | --- | --- | --- | --- |
| PowerStrips | `FG-PS-1` (y `-2`, `-4` si se publican) | Cuidado personal | Otra (parche/banda) | Pendiente |
| FrequenSeaPRO | `FG-FSP-1` | Suplementos | Bebida (confirmar formato de la "toma") | Pendiente |
| AIM | `FG-AIM-1` | Suplementos | Cápsulas | Pendiente |

Si ForeverGreen tiene códigos oficiales de producto, se usan esos en vez de los propuestos. Las líneas de la marca ("Bandas de Poder", "Tecnología TransArmor") se muestran en su landing y no se convierten en categorías globales, que son compartidas entre marcas.

## Contenido que falta por producto

Fotos oficiales en buena resolución, descripción, ingredientes/composición, modo de uso, advertencias, alérgenos y contenido neto exacto. **No se redactan descripciones inventadas.** Lo ideal es el material de marketing aprobado por ForeverGreen.

## Identidad visual

- Logo de la lista: wordmark "FOREVERGREEN" en gris oscuro (≈ `#3F3F41`), "NEW GEN" y un pino en verde. La imagen es un JPEG de baja resolución: los colores son aproximados.
- Hace falta el logo oficial (SVG o PNG con fondo transparente) y, si existe, el manual de marca con los colores oficiales.
- Compatibilidad con la regla multimarca: el primario de Salud Plena es el azul `#0053A6`, así que una marca verde y gris se distingue bien al entrar en su landing. Su verde puede parecerse al verde de acento de Salud Plena (`#27A22C`); no incumple la regla, pero conviene que la landing de ForeverGreen use el gris o su verde como identidad dominante.

## Verificación previa a publicar la marca (D-63)

Las empresas multinivel suelen tener políticas para distribuidores sobre sitios web propios, venta en línea, uso del nombre y logo, y precios de reventa. Antes de publicar la landing (F5) conviene revisar el contrato o política de distribuidor de ForeverGreen, o pedir confirmación por escrito, sobre:

- si se permite vender en un sitio propio,
- si se permite usar su nombre, logo e imágenes oficiales,
- si hay un precio de venta obligatorio o mínimo.

No bloquea F1–F4 (se puede desarrollar con la marca en borrador).
