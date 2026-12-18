# Design system — Salud Plena

**Estado:** base cromática fijada en F0 a partir del logo. Tipografía, componentes, espaciado y breakpoints se completan en F5.01.

## Fuente de verdad

- Logo: [`Logo-SaludPlenaBolivia.png`](../Logo-SaludPlenaBolivia.png) — PNG 1254×1254, fondo blanco opaco.
- Composición: isotipo (figura humana azul dentro de un círculo partido azul/verde, con dos hojas verdes), wordmark "Salud Plena" en azul y "BOLIVIA" espaciado en verde entre dos líneas finas.
- Colores medidos sobre los píxeles del logo (mediana de cada tinta, más de 90 000 px de azul y 36 000 de verde):

| Tinta | Hex | RGB |
| --- | --- | --- |
| Azul Salud Plena | `#0053A6` | 0, 83, 166 |
| Verde Salud Plena | `#27A22C` | 39, 162, 44 |

## Paleta institucional propuesta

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
| `--sp-color-danger` | `#B42318` | Errores, agotado | 6,57:1 sobre blanco |
| `--sp-color-warning` | `#B54708` | "A pedido", avisos | 5,43:1 sobre blanco |

### Reglas de uso

1. **El azul es el color de acción y de identidad; el verde es el acento.** Esto conserva el tono "sereno y neutral" que pide el plan y evita competir con las marcas.
2. Verde del logo (`#27A22C`) nunca en texto menor a 24 px (o 18,66 px en negrita). Para texto verde usar `--sp-color-secondary-strong`.
3. Nunca verde sobre azul ni azul sobre verde para transmitir información: 2,26:1.
4. Los estados no dependen solo del color: "Disponible", "A pedido" y "Agotado" llevan texto y, opcionalmente, ícono.
5. **Regla multimarca:** el color primario de una marca no puede coincidir con el azul `#0053A6` ni estar demasiado cerca de él. Propuesta para F3: el panel calcula la distancia ΔE2000 entre el primario de la marca y el de Salud Plena y avisa si es menor que 10, además de validar contraste ≥ 4,5:1 del texto de la marca sobre su fondo.
6. Las marcas se expresan con `brand_themes` (CSS custom properties validadas). Los tokens de Salud Plena son el valor por defecto cuando no hay marca o hay varias filtradas.

## Tipografía (a decidir en F5.01)

El wordmark usa una sans geométrica de terminaciones redondeadas. Criterios para elegir la familia:

- Sans geométrica o humanista, legible en móvil y con soporte completo de español (tildes, ñ, ¿¡).
- Variable y con licencia libre (OFL), **autoalojada** (sin CDN de terceros, por rendimiento y privacidad).
- Una sola familia para titulares y texto, o dos como máximo.

No se fija la familia en F0 para no adelantar decisiones de F5.

## Activos de logo pendientes (D-56)

| Activo | Necesidad | Estado |
| --- | --- | --- |
| SVG vectorial completo | Encabezado nítido en cualquier tamaño | Falta |
| Isotipo solo (sin texto) | Favicon, avatar, carga | Falta (se puede recortar del PNG como provisional) |
| Versión horizontal (isotipo + wordmark en línea) | Encabezado móvil de poca altura | Falta |
| Fondo transparente | Uso sobre `surface-alt` y fotos | Falta |
| Versión monocroma blanca | Pie de página oscuro, sobre fotos | Falta |
| Favicon 32/64 px y `apple-touch-icon` 180 px | Pestaña del navegador | Se generan del isotipo en F5 |
