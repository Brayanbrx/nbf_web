# PLANS — Salud Plena Bolivia

Estado global del proyecto. Documento maestro: [Plan Salud Plena v4.0](Plan%20Salud%20Plena%20v4.0.md). Cada fase tiene su archivo en [docs/phases/](docs/phases/). Estados: `TODO`, `IN_PROGRESS`, `REVIEW`, `BLOCKED`, `DONE`.

**Última actualización:** 2026-12-20

## Fases

| Fase | Entrega | Estado | Detalle |
| --- | --- | --- | --- |
| F0 | Decisiones, contenido y alcance confirmado | `IN_PROGRESS` | [F00.md](docs/phases/F00.md) |
| F1 | Entorno Docker reproducible, stack, SMTP local y CI (v0.1.0) | `DONE` (2026-12-18; por confirmar la CI en verde tras la próxima subida) | [F01.md](docs/phases/F01.md) |
| F2 | Autenticación administrativa, RBAC y cuentas de cliente (v0.2.0) | `DONE` (2026-12-19; por confirmar la CI en verde tras la próxima subida) | [F02.md](docs/phases/F02.md) |
| F3 | Catálogos base y pipeline de imágenes (v0.3.0) | `DONE` (2026-12-19; por confirmar la CI en verde tras la próxima subida) | [F03.md](docs/phases/F03.md) |
| F4 | CRUD de productos y catálogo SSR (v0.4.0) | `DONE` (2026-12-19; pendientes los productos reales y la CI en verde tras la próxima subida) | [F04.md](docs/phases/F04.md) |
| F5 | Storefront y primera landing multimarca (v0.5.0) | `DONE` (2026-12-19; el diseño podrá reestructurarse; pendientes los datos del negocio y la CI en verde tras la próxima subida) | [F05.md](docs/phases/F05.md) |
| F6 | Carrito, compra invitada/con cuenta e historial (v0.6.0) | `DONE` (2026-12-19; pendientes probar WhatsApp en un teléfono y la CI en verde tras la próxima subida) | [F06.md](docs/phases/F06.md) |
| F7 | Cotización final, QR, pagos y pedidos (v0.7.0) | `DONE` (2026-12-19; pendientes el QR real y la CI en verde tras la próxima subida) | [F07.md](docs/phases/F07.md) |
| F8 | Excel, configuración, analítica y clientes (v0.8.0) | `DONE` (2026-12-19; por confirmar la CI en verde) | [F08.md](docs/phases/F08.md) |
| F9 | Respaldo, restauración y operación (v0.9.0) | `DONE` (2026-12-19; por confirmar la CI en verde; la copia externa se configura al desplegar) | [F09.md](docs/phases/F09.md) |
| F10 | Endurecimiento, staging y lanzamiento (v1.0.0) | `BLOCKED` (en espera: el responsable decidió no desplegar aún; lo que no necesita servidor está hecho y ensayado el 2026-12-19; faltan servidor, dominio, SMTP, datos del negocio y aprobación) | [F10.md](docs/phases/F10.md) |
| F11 | Segunda marca (v1.1.0) | `DONE` (2026-12-19, con marcas de demostración; ForeverGreen publicada en local; por confirmar la CI en verde) | [F11.md](docs/phases/F11.md) |
| F12 | Combos y evolución V2 (v2.0.0 inicial) | `DONE` (2026-12-19; por confirmar la CI en verde) | [F12.md](docs/phases/F12.md) |

## Qué sigue

**Página de inicio editable (2026-12-20, en revisión local).** En el panel, «Página de inicio» permite ordenar, ocultar y añadir secciones, configurar el aspecto y probar la portada antes de guardar. [Uso y pruebas](docs/phases/F05.md#editor-de-la-página-de-inicio--2026-12-20).

**Editor de marcas (2026-12-20, en revisión local).** Se amplió a 13 tipos de sección, entre ellos video de YouTube, con vista previa adaptable, plantilla inicial y ordenación táctil. [Uso, alcance y pruebas](docs/phases/F05.md#ampliación-del-editor-de-marcas--2026-12-20). Se mantienen los estados de las fases y la espera de F10.

**Página de producto (2026-12-20, en revisión local).** Frase destacada, secciones, videos y preguntas frecuentes editables en cada producto. [Uso y pruebas](docs/phases/F05.md#página-de-producto-editable--2026-12-20).

**Pago en efectivo (2026-12-20).** Además del QR, configurable en Ajustes. En revisión local: [F07](docs/phases/F07.md#pago-en-efectivo--2026-12-20) y [ADR-0013](docs/adr/0013-pago-en-efectivo.md).

**ForeverGreen (2026-12-20).** Página de la marca y fichas de los 3 productos cargadas y publicadas en local. [Contenido y datos por confirmar](docs/catalog/forevergreen/README.md#contenido-cargado--2026-12-20).

La [guía para trabajar en local](docs/LOCAL.md) reúne los accesos del panel y la comprobación de un respaldo antes del traslado. F10 permanece en espera.

1. El responsable carga su información en su equipo: contacto, textos, QR, marcas, productos y fotos. Antes conviene quitar los datos de demostración.
2. Guarda respaldos desde el panel. El último sirve para abrir en el servidor sin volver a cargar nada ([guía](docs/BACKUP_RECOVERY.md#de-tu-equipo-al-servidor)).
3. Sube los cambios a GitHub y se comprueba la CI.
4. Cuando decida desplegar, se retoma [F10](docs/phases/F10.md).

## F0 — tareas

| ID | Estado | Nota |
| --- | --- | --- |
| F0.01 | `IN_PROGRESS` | Propuesta de proyecto nuevo (ADR-0001), falta confirmar |
| F0.02 | `IN_PROGRESS` | Primera marca: ForeverGreen. Solo precio público, lista vigente, tipo de cambio 9,80 editable por marca. Faltan fotos, textos y política de distribuidor (no bloquea F1) |
| F0.03 | `IN_PROGRESS` | Paleta extraída del logo; WhatsApp, ciudad y horario pendientes |
| F0.04 | `IN_PROGRESS` | REQUIREMENTS.md y ADR 0001–0007 redactados como propuesta |
| F0.05 | `IN_PROGRESS` | Host verificado; remoto, registry, VPS y horas pendientes |

## Para iniciar F1

Gate aprobado (D-01, D-51, D-54). F1 iniciada el 2026-12-17, tras la subida del responsable. Las subidas a GitHub las hace siempre el responsable; Claude no hace `push`. Ver [registro de decisiones](docs/phases/F00.md#registro-de-decisiones).

## Documentos

- [docs/phases/F00.md](docs/phases/F00.md): registro de decisiones y evidencia del host
- [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md): matriz REQ-ID → fase → criterio → prueba
- [docs/adr/](docs/adr/): decisiones de arquitectura
- [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md): paleta institucional del logo y reglas de contraste
- [docs/phases/F01.md](docs/phases/F01.md): backlog de F1 con criterios de aceptación
- [docs/phases/F02.md](docs/phases/F02.md): seguridad, roles y cuentas de cliente; gate y evidencia
- [docs/phases/F03.md](docs/phases/F03.md): marcas, categorías, objetivos e imágenes; gate y evidencia
- [docs/phases/F04.md](docs/phases/F04.md): productos y catálogo; gate y evidencia
- [docs/phases/F05.md](docs/phases/F05.md): tienda, identidad de marca y ajustes del sitio; gate y evidencia
- [docs/phases/F06.md](docs/phases/F06.md): carrito y pedidos; gate y evidencia
- [docs/phases/F07.md](docs/phases/F07.md): cotización, QR, pagos y entrega; gate y evidencia
- [docs/phases/F08.md](docs/phases/F08.md): indicadores del panel, Excel, configuración y clientes
- [docs/phases/F09.md](docs/phases/F09.md): respaldos, restauración y avisos; gate y evidencia
- [docs/phases/F10.md](docs/phases/F10.md): endurecimiento, ensayo de lanzamiento y lo que falta para abrir
- [docs/phases/F11.md](docs/phases/F11.md): segunda marca, ForeverGreen y problemas de reutilización
- [docs/phases/F12.md](docs/phases/F12.md): combos, evidencia y lo que sigue en V2
- [docs/OPERATIONS.md](docs/OPERATIONS.md): operación diaria, puesta en marcha, despliegue y baja de cuentas
- [docs/BACKUP_RECOVERY.md](docs/BACKUP_RECOVERY.md): respaldos, restauración y guía de incidentes
- [docs/api/permissions.md](docs/api/permissions.md): permiso que exige cada endpoint del panel
- [docs/catalog/forevergreen/](docs/catalog/forevergreen/README.md): primera marca, lista de precios y pendientes

## Riesgos abiertos

| Riesgo | Mitigación | Fase |
| --- | --- | --- |
| Un solo servidor: si se pierde, la tienda se detiene | Copia externa cifrada y restauración ensayada ([BACKUP_RECOVERY.md](docs/BACKUP_RECOVERY.md)) | F9 |
| Sin la clave privada no se abren las copias externas | Guardarla en dos lugares fuera del servidor y probarla cada mes | F9 |
| Node 22.15 y Java 21 del host son incompatibles con el stack | Todo se ejecuta en contenedores; CLAUDE.md lo prohíbe | F1 |
| Contenido de ForeverGreen incompleto (fotos, textos, presentaciones sin precio público) | Datos sintéticos hasta tener los reales; decisiones D-60…D-64 | F4 |
| Política de distribuidor de ForeverGreen podría limitar venta online o uso de marca | Revisar contrato antes de publicar la landing (D-63) | F5 |
| Tipo de cambio "temporal" 9,80 Bs/USD | Tipo de cambio por marca editable en el panel, con vista previa y auditoría (ADR-0007) | F3/F4 |
| Verde del logo con contraste 3,34:1 | Usar `#1B7F20` para texto verde | F5 |
