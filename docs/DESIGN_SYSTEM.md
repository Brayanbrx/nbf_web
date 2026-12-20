# Design system — Salud Plena

**Estado:** completo desde F5.01; aprobado el 2026-12-19; el responsable prevé reestructurar el diseño más adelante.

## Fuente de verdad

- Logo: [`Logo-SaludPlenaBolivia.png`](../Logo-SaludPlenaBolivia.png) — PNG 1254×1254, fondo blanco opaco.
- Composición: isotipo (figura humana azul dentro de un círculo partido azul/verde, con dos hojas verdes), wordmark "Salud Plena" en azul y "BOLIVIA" espaciado en verde entre dos líneas finas.
- Colores medidos sobre los píxeles del logo (mediana de cada tinta, más de 90 000 px de azul y 36 000 de verde):

| Tinta | Hex | RGB |
| --- | --- | --- |
| Azul Salud Plena | `#0053A6` | 0, 83, 166 |
| Verde Salud Plena | `#27A22C` | 39, 162, 44 |

## Paleta institucional

Contraste calculado con la fórmula de luminancia relativa de WCAG 2.x. AA texto normal ≥ 4,5:1; AA texto grande y componentes de interfaz ≥ 3:1.

| Token | Hex | Uso | Contraste |
| --- | --- | --- | --- |
| `--sp-color-primary` | `#0053A6` | Marca, botones primarios, enlaces, encabezados | 7,53:1 sobre blanco (AAA). Texto blanco encima: 7,53:1 |
| `--sp-color-primary-strong` | `#003E80` | Hover/active del primario | 10,50:1 sobre blanco |
| `--sp-color-primary-soft` | `#EAF1FA` | Fondos de sección, chips, estado seleccionado | Primario encima: 6,62:1 |
| `--sp-color-secondary` | `#27A22C` | Acento: iconos, ilustraciones, bordes, indicadores, texto **grande** | 3,34:1 sobre blanco — **no usar en texto normal ni como fondo de texto blanco** |
| `--sp-color-secondary-strong` | `#1B7F20` | Verde para texto pequeño, etiquetas "Disponible", botón secundario con texto blanco | 5,12:1 sobre blanco (AA) |
| `--sp-color-secondary-soft` | `#E8F4E8` | Fondos de éxito / bienestar | Verde fuerte encima: 4,52:1 |
| `--sp-color-text` | `#1A2433` | Texto principal | 15,62:1 sobre blanco |
| `--sp-color-text-muted` | `#4B5563` | Texto secundario, metadatos | 7,56:1 sobre blanco |
| `--sp-color-surface` | `#FFFFFF` | Fondo de tarjetas y páginas | — |
| `--sp-color-surface-alt` | `#F6F8F7` | Fondo alterno, neutro con un matiz verde muy leve | Texto encima: 14,65:1 |
| `--sp-color-on-primary` | `#FFFFFF` | Texto sobre el primario | 7,53:1 |
| `--sp-color-deep` | `#003E80` | Pie y franjas, siempre con texto blanco | 10,50:1 |
| `--sp-color-accent` | `#27A22C` | Adornos. Nunca texto | — |
| `--sp-color-success` | `#1B7F20` | «Disponible», confirmaciones. No cambia con la marca | 5,12:1 sobre blanco |
| `--sp-color-danger` | `#B42318` | Errores, agotado | 6,57:1 sobre blanco |
| `--sp-color-warning` | `#B54708` | "A pedido", avisos | 5,43:1 sobre blanco |

### Reglas de uso

1. **El azul es el color de acción y de identidad; el verde es el acento.** Esto conserva el tono "sereno y neutral" que pide el plan y evita competir con las marcas.
2. Verde del logo (`#27A22C`) nunca en texto menor a 24 px (o 18,66 px en negrita). Para texto verde usar `--sp-color-secondary-strong`.
3. Nunca verde sobre azul ni azul sobre verde para transmitir información: 2,26:1.
4. Los estados no dependen solo del color: "Disponible", "A pedido" y "Agotado" llevan texto y, opcionalmente, ícono.
5. **Regla multimarca:** el color primario de una marca no puede coincidir con el azul `#0053A6` ni estar demasiado cerca de él. El panel calcula (F3, `ThemeCheck`) la distancia ΔE2000 entre el primario de la marca y el de Salud Plena y avisa si es menor que 10, además de validar contraste ≥ 4,5:1 del texto de la marca sobre su fondo.
6. Las marcas se expresan con `brand_themes` (CSS custom properties validadas). Los tokens de Salud Plena son el valor por defecto cuando no hay marca o hay varias filtradas.

## Tipografía

Fuentes variables (pesos 400 a 800), recortadas al alfabeto latino y servidas por la propia tienda. Licencia OFL, guardada junto a cada archivo en `frontend/projects/shared/styles/fonts/`.

| Familia | Uso | Peso |
| --- | --- | --- |
| Figtree | Salud Plena y el panel. Es la más cercana a las letras del logo | 20 KB |
| Archivo | Marcas que eligen «moderna» | 35 KB |
| Literata | Marcas que eligen «clásica» | 86 KB |
| Nunito | Marcas que eligen «redondeada» | 39 KB |

El navegador solo descarga las que usa la página. Escala de títulos fluida, sin saltos entre pantallas: `text-display` (40 a 80 px, portadas), `text-headline` (32 a 52 px, título de página) y `text-title` (24 a 36 px, secciones). El texto corre a 16 px como mínimo, con líneas de menos de 70 caracteres.

## Apariencia del inicio

El editor de inicio ofrece Figtree, Archivo, Literata y Nunito, cinco colores y cuatro opciones de esquinas. El botón «Restablecer aspecto institucional» recupera los valores de Salud Plena sin alterar las secciones. El panel avisa si el contraste del texto o del color principal con el fondo baja de 4,5 a 1. Si se elige el verde del logo para texto o color principal, se aplica el verde oscuro `#1B7F20`.

El color secundario pinta el segundo arco alrededor del producto. El acento aparece bajo los títulos de las secciones de catálogo y compra. El tema se limita al cuerpo del inicio. Las tarjetas de las marcas conservan sus propias identidades.

## Identidad de una marca

El panel pide cinco colores, una letra y un tipo de esquina. `themeVariables` (`shared/lib/brand-theme.ts`) calcula los demás tonos y la tienda los aplica como variables `--sp-*` en `sp-root`:

- El texto sobre el primario es blanco o casi negro, el que mejor se lea.
- El texto secundario y el fondo del pie se oscurecen o aclaran lo justo para cumplir el contraste.
- Los colores de «Disponible», «A pedido» y «Agotado» son los mismos en todas las marcas; se aclaran si el fondo es oscuro.
- Las fotos de producto van siempre sobre blanco.

| Página | Encabezado | Colores y letra | Pie |
| --- | --- | --- | --- |
| Página de inicio | Salud Plena | Tema de inicio, por defecto Salud Plena | Salud Plena |
| Página de la marca | Logo y menú de la marca | Marca | Marca |
| Catálogo con una sola marca, o ficha de producto | Logo de la marca, menú común | Marca | Salud Plena, con el color de la marca |
| Todo lo demás, o catálogo con dos o más marcas | Salud Plena | Salud Plena | Salud Plena |

Con una marca abierta siempre está arriba «Volver a Salud Plena Bolivia», y cambian también el ícono y el color de la barra del navegador. Los colores pasan de una identidad a otra en 450 ms.

## Componentes y medidas

- Clases comunes en `shared/styles/components.css`: `btn`, `card`, `input`, `alert`, `link`, `wrap` (ancho máximo 80rem). Las de la tienda, en `storefront/src/styles.css`: `nav-link`, `footer-link`, `disclosure`.
- Áreas táctiles de 44 px (36 px en el menú del panel cuando se usa ratón); foco visible con contorno de 2 px.
- Cortes: 640, 768, 1024 (menú completo y filtros a la vista) y 1280 px. Mínimo admitido, 360 px.
- **Secciones de marca y de producto:** fondo blanco, suave o del color de la marca. Sobre el color de la marca, textos, íconos y botones cambian al tono que se lee encima.
- **Ficha de producto:** la barra de compra aparece abajo al pasar los botones principales; no se muestra si el producto está agotado.
- **Movimiento:** el círculo partido del logo se cierra alrededor de un producto al abrir la portada, y los colores cambian al entrar a una marca. Nada más se mueve solo. Con «reducir movimiento» activado en el sistema, ninguna de las dos.

## Activos del logo

En `frontend/projects/storefront/public/brand/`. Los SVG se trazaron a partir del PNG: son fieles al original (menos del 1 % de los píxeles difiere, en los bordes).

| Archivo | Uso |
| --- | --- |
| `logo.svg` | Logo completo, fondo transparente |
| `logo-horizontal.svg` y `logo-horizontal-blanco.svg` | Encabezado y pie |
| `isotipo.svg` e `isotipo-blanco.svg` | Ícono de la pestaña, enlace de vuelta |
| `compartir.png` (1200 × 630) | Al compartir páginas sin foto propia |
| `apple-touch-icon.png`, `icon-192.png`, `favicon.ico` | Teléfonos y navegadores antiguos |

Si en el panel se cambia el nombre del sitio, el encabezado pasa a mostrar el isotipo con el nombre nuevo, porque el logo lleva escrito el actual.
