# PLANS — Salud Plena Bolivia

Estado global del proyecto. Documento maestro: [Plan Salud Plena v4.0](Plan%20Salud%20Plena%20v4.0.md). Cada fase tiene su archivo en [docs/phases/](docs/phases/). Estados: `TODO`, `IN_PROGRESS`, `BLOCKED`, `DONE`.

**Última actualización:** 2026-12-17

## Fases

| Fase | Entrega | Estado | Detalle |
| --- | --- | --- | --- |
| F0 | Decisiones, contenido y alcance confirmado | `IN_PROGRESS` | [F00.md](docs/phases/F00.md) |
| F1 | Entorno Docker reproducible, stack, SMTP local y CI (v0.1.0) | `IN_PROGRESS` (pruebas OK; pendiente CI en GitHub y visto bueno) | [F01.md](docs/phases/F01.md) |
| F2 | Autenticación administrativa, RBAC y cuentas de cliente (v0.2.0) | `TODO` | — |
| F3 | Catálogos base y pipeline de imágenes (v0.3.0) | `TODO` | — |
| F4 | CRUD de productos y catálogo SSR (v0.4.0) | `TODO` | — |
| F5 | Storefront y primera landing multimarca (v0.5.0) | `TODO` | — |
| F6 | Carrito, compra invitada/con cuenta e historial (v0.6.0) | `TODO` | — |
| F7 | Cotización final, QR, pagos y pedidos (v0.7.0) | `TODO` | — |
| F8 | Excel, configuración, analítica y clientes (v0.8.0) | `TODO` | — |
| F9 | Respaldo, restauración y operación (v0.9.0) | `TODO` | — |
| F10 | Endurecimiento, staging y lanzamiento (v1.0.0) | `TODO` | — |
| F11 | Segunda marca (v1.1.0) | `TODO` | — |
| F12 | Combos y evolución V2 | `TODO` | — |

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
- [docs/catalog/forevergreen/](docs/catalog/forevergreen/README.md): primera marca, lista de precios y pendientes

## Riesgos abiertos

| Riesgo | Mitigación | Fase |
| --- | --- | --- |
| Node 22.15 y Java 21 del host son incompatibles con el stack | Todo se ejecuta en contenedores; CLAUDE.md lo prohíbe | F1 |
| Logo solo en PNG con fondo blanco | Pedir SVG o vectorizar en F5 (D-56) | F5 |
| Contenido de ForeverGreen incompleto (fotos, textos, presentaciones sin precio público) | Datos sintéticos hasta F4.05; decisiones D-60…D-64 | F4 |
| Política de distribuidor de ForeverGreen podría limitar venta online o uso de marca | Revisar contrato antes de publicar la landing (D-63) | F5 |
| Tipo de cambio "temporal" 9,80 Bs/USD | Tipo de cambio por marca editable en el panel, con vista previa y auditoría (ADR-0007) | F3/F4 |
| Verde del logo con contraste 3,34:1 | Usar `#1B7F20` para texto verde | F5 |
