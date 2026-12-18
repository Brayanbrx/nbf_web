# Architecture Decision Records

Solo se registran decisiones relevantes y difíciles de revertir. Formato: contexto, decisión, consecuencias y alternativas descartadas. Estados: `Propuesta`, `Aceptada`, `Reemplazada por ADR-XXXX`. Una ADR aceptada no se edita: se reemplaza con otra.

| ADR | Título | Estado |
| --- | --- | --- |
| [0001](0001-proyecto-nuevo-monorepo.md) | Proyecto nuevo en monorepo | Propuesta |
| [0002](0002-monolito-modular-same-origin.md) | Monolito modular y dos aplicaciones Angular bajo el mismo origen | Propuesta |
| [0003](0003-docker-compose-por-entornos.md) | Todo en Docker Compose, con un archivo por entorno | Propuesta |
| [0004](0004-identidades-y-sesiones.md) | Dos tipos de identidad con sesiones de servidor | Propuesta |
| [0005](0005-compra-invitada-cuenta-opcional.md) | Compra como invitado por defecto y cuenta opcional | Propuesta |
| [0006](0006-politica-de-vigencias.md) | Política de vigencias de pedidos, cotizaciones, tokens y sesiones | Propuesta |
| [0007](0007-precios-en-bs-con-origen-usd.md) | Precio base en la moneda de la marca y tipo de cambio por marca | Aceptada (funcional) |

ADR previstas para fases posteriores (no se redactan aún): token de pedido en fragmento + intercambio seguro (antes de F6), almacenamiento de medios (F3), aceptación de cotización (F7), importación (F8), política de caché/CDN (F10), línea de pedido discriminada para combos (F12).
