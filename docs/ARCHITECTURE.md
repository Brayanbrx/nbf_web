# Arquitectura

Resumen operativo. El detalle y las razones están en el [Plan v4.0](../Plan%20Salud%20Plena%20v4.0.md) y en las [ADR](adr/README.md).

## Vista general

```mermaid
flowchart LR
  U[Navegador] -->|HTTPS| GW[gateway · Caddy]
  GW -->|/api/*| BE[backend · Spring Boot]
  GW -->|/admin/*| AD[admin · Angular CSR]
  GW -->|/media/*| MP[(media_data/public · solo lectura)]
  GW -->|resto| SF[storefront · Angular SSR]
  SF -->|http://backend:8080| BE
  BE --> DB[(PostgreSQL 18)]
  MIG[migration · backend perfil migrate] --> DB
  BE -.dev/test.-> MAIL[mailpit]
```

- **Mismo origen:** tienda, panel, API y medios bajo un único dominio, para cookies host-only y CSRF simple (ADR-0002).
- **Redes Docker:** `edge` (solo gateway publica puertos), `app` (gateway, tienda, panel, backend), `data` (interna: base, migraciones, backend), `mail` (interna, desarrollo y pruebas).
- **Base de datos:** dos usuarios. `saludplena_migrator` es dueño del esquema y lo usa solo el job `migration` (la misma imagen del backend con el perfil `migrate`: aplica las migraciones y termina). `saludplena_app` tiene solo DML y lo usa el backend. El backend arranca Flyway en modo **validate**: si hay migraciones pendientes o modificadas, no arranca.

## Backend: monolito modular

Paquete raíz `bo.saludplena`. Un paquete por módulo funcional (nombres técnicos en inglés):

| Módulo | Responsabilidad | Fase |
| --- | --- | --- |
| `brands` | Marcas, temas, landings, moneda base y tipo de cambio | F3 |
| `catalog` | Productos, categorías, objetivos de bienestar, búsqueda | F3/F4 |
| `bundles` | Combos: composición, precio, disponibilidad y publicación | F12 |
| `orders` | Solicitudes, cotizaciones, estados, pagos, reglas de los pedidos y QR de cobro | F6/F7 |
| `imports` | Plantilla y exportación de Excel, vista previa, confirmación por lotes y fotos en ZIP | F8 |
| `analytics` | Totales diarios de búsquedas sin resultados y clics de WhatsApp, sin datos de personas | F8 |
| `backups` | Solicitudes y estado de respaldos. Los crea el servicio `ops` ([ADR-0011](adr/0011-respaldos-y-despliegue.md)) | F9 |
| `content` | Ajustes del sitio (nombre, contacto, redes) y páginas legales | F5/F8 |
| `users` | Personal, roles y permisos | F2 |
| `customers` | Cuentas opcionales y administración de clientes. El historial asociado se consulta en `orders` con ambos permisos de lectura | F2/F6/F8 |
| `notifications` | Correo (adaptador SMTP) y outbox | F1/F2 |
| `security` | Sesiones, CSRF, autorización | F2 |
| `media` | Imágenes y derivados WebP/AVIF | F3 |
| `audit` | Auditoría de operaciones sensibles | F2 |
| `integrations` | WhatsApp, QR, Excel, archivos | varias |
| `shared` | Problem Details, request ID, configuración común | F1 |
| `system` | Estado técnico público | F1 |

Reglas comprobadas automáticamente (`ArchitectureTest`):

1. Ningún campo `double`/`float` en el backend (dinero con `BigDecimal`).
2. Los `*Repository` de un módulo solo se usan dentro de ese módulo.
3. Los controladores no dependen de repositorios.

Convenciones: interfaz solo cuando hay algo externo detrás (`EmailSender` → `SmtpEmailSender`); DTO por operación; nunca exponer entidades JPA.

## API

- Prefijo `/api/v1`; públicas en `/api/v1/public/**`; acceso del personal en `/api/v1/auth/**`; administrativas en `/api/v1/admin/**`; cliente en `/api/v1/customer/**`.
- Errores `application/problem+json` con `code`, `detail`, `fieldErrors` y `traceId`. El `traceId` es el `X-Request-Id` que genera el gateway; el valor que envía el cliente se descarta.
- Contrato: [api/openapi.yaml](api/openapi.yaml), generado por las pruebas de integración. Swagger UI solo en desarrollo (`/api/swagger-ui.html`).
- Actuator solo en el puerto interno 8081 (healthchecks de Docker); el gateway no lo enruta.

## Seguridad

Decisión y razones en [ADR-0004](adr/0004-identidades-y-sesiones.md).

- **Denegado por defecto.** `SecurityConfig` separa los espacios de cada identidad; cada endpoint del panel declara su permiso con `@PreAuthorize`. Si falta, `EndpointPermissionMatrixIT` falla. Matriz: [api/permissions.md](api/permissions.md).
- **Sesión.** `SessionManager` la abre y la cierra; `SessionAuthenticationFilter` comprueba en cada petición estado, versión y límite absoluto. Desactivar a alguien o quitarle un permiso vale desde su siguiente petición.
- **CSRF.** Cookie `XSRF-TOKEN` y cabecera `X-XSRF-TOKEN`. En Angular lo gestiona `csrfInterceptor` (`shared`).
- **Sin escalamiento.** `RolePolicy` impide conceder o gestionar permisos que el operador no tiene, cambiarse a uno mismo y dejar el sistema sin administradores. Conceder el rol protegido pide la contraseña.
- **Auditoría.** `AuditService` escribe en la misma transacción que la operación; el usuario de base del backend no puede editar ni borrar registros.
- **Correo.** Nunca se envía dentro de la petición: se guarda cifrado en `notification_outbox` y un trabajador lo entrega con reintentos. El contenido se borra al terminar.
- **Permiso nuevo:** fila en una migración, `@PreAuthorize` en el endpoint y entrada en el menú (`layout/shell.ts`) si tiene pantalla.

## Marcas e imágenes

- **Marca, tema y secciones** comparten versión: si dos personas editan la misma marca, la segunda recibe un aviso en vez de borrar el trabajo de la primera. El tema son valores de listas cerradas, nunca CSS.
- **API pública** (`/api/v1/public/brands`, `/categories`, `/wellness-goals`): solo lo publicado o activo, sin tipo de cambio ni identificadores internos. Si se pide la dirección antigua de una marca, la respuesta trae la vigente en `slug` y la tienda redirige con 301. La lista de marcas incluye su tema: con ella, el catálogo y las fichas se visten sin otra consulta.
- **Imágenes** ([ADR-0008](adr/0008-almacenamiento-de-medios.md)): `MediaService` valida, crea las variantes y guarda. Los demás módulos guardan solo el ID y piden las imágenes a `MediaService`.
- **Imagen nueva en otro módulo:** clave foránea a `media_assets` (impide borrarla mientras se use) y `requirePurpose` al guardar.

## Productos y catálogo

En F8, `imports` genera la plantilla y el catálogo XLSX con las mismas columnas. `CatalogExport` lee las marcas mediante `BrandDirectory` y los productos por cursor en una transacción de lectura repetible. El libro se escribe por bloques con Apache POI, con precios decimales y texto explícito. Véase [el formato y los permisos](phases/F08.md).

- **Precio** ([ADR-0007](adr/0007-precios-en-bs-con-origen-usd.md)): el producto guarda `base_price` en la moneda de la marca y `price` en bolivianos. Solo `ProductPricing` calcula el segundo. Cambiar el tipo de cambio recalcula los productos de la marca en la misma transacción, con la marca bloqueada: nadie crea ni cambia un precio con el valor anterior a medio camino.
- **Entre módulos:** `catalog` lee las marcas con `BrandDirectory`; `brands` pide el recálculo con la interfaz `BrandProducts`, que implementa `catalog`. Ninguno toca las tablas del otro.
- **Qué es público:** producto publicado **y** marca publicada. La condición está en las consultas de `ProductCatalog`, así que lista, ficha, destacados y relacionados la comparten.
- **Búsqueda:** `search_normalize` (sin tildes ni mayúsculas) con índice de trigramas. Cada palabra puede estar en el nombre, el código, los textos, la marca o la categoría, y tienen que aparecer todas.
- **Direcciones de la tienda:** filtros en español (`marca`, `categoria`, `objetivo`, `presentacion`, `disponibilidad`, `precio-min`, `precio-max`, `orden`, `buscar`, `pagina`). Es un formulario GET: funciona sin JavaScript. Lo que no se entiende se ignora.
- **Respuestas del servidor:** 404 si el producto no existe o no es público, 301 si la dirección es antigua y 503 si la API no responde.

## Ajustes del sitio y páginas legales

- `site_settings` tiene una sola fila. `GET /public/settings` entrega el nombre, el contacto, las redes y la lista de páginas publicadas. Cada red social solo admite direcciones de su propio dominio.
- `store_texts` tiene una sola fila con los textos de la portada y de «Cómo comprar». Viajan en `GET /public/settings`. La tienda solo trae en el código unos textos mínimos, por si la API no responde.
- `content_pages` guarda texto plano («## » para subtítulos, «- » para listas). La tienda lo interpreta sin HTML. Un texto que todavía tenga «[completar» no se puede publicar.

## Pedidos

- **Estados:** `OrderStatus` contiene la tabla de pasos y `Order.moveTo` es el único lugar donde cambia el estado. Cada paso tiene su ruta y su permiso en `OrderAdminController`.
- **Concurrencia:** `OrderFlowService` bloquea el pedido y compara la versión que veía el vendedor. Estado, historial y auditoría se guardan juntos.
- **Cotizaciones y pagos** ([ADR-0010](adr/0010-cotizacion-y-pago.md)): el usuario de base del backend no puede modificarlos ni borrarlos.
- **Invitado y cliente** aceptan y ven el QR por el mismo código. Solo cambia cómo se autoriza: el token o el dueño de la sesión.
- **QR:** es una imagen privada. La tienda la pide con la autorización del pedido y la muestra desde la memoria del navegador.
- **Reglas:** `order_settings` tiene una sola fila. `GET /public/settings` publica solo las que necesita la tienda (límites y datos obligatorios), con la interfaz `OrderRules`.
- **Línea de producto o de combo** ([ADR-0012](adr/0012-combos-y-linea-de-pedido.md)): `OfferCatalog` reúne lo que se puede pedir, sea un producto o un combo, y el resto del flujo no los distingue. La composición vendida se copia en `order_item_components`.

## Combos

- `bundles` lee los productos con `ProductDirectory` y sus fotos con `MediaService`. `orders` y `content` dependen de él, nunca al revés.
- El precio por suma y la disponibilidad se calculan al consultar: no hay nada que recalcular cuando cambia un producto o un tipo de cambio.
- En el carrito, un combo se guarda como `combo:<dirección>`, porque un producto y un combo pueden tener la misma dirección.

## Frontend

| Proyecto | Renderizado | Ruta | Imagen de ejecución |
| --- | --- | --- | --- |
| `storefront` | SSR híbrido + hidratación | `/` | Node (servidor Express empaquetado) |
| `admin` | CSR | `/admin/` | Caddy estático con fallback SPA |
| `shared` | Librería | — | Se resuelve desde el código fuente (`tsconfig` paths) |

- Todo el código llama a la API con rutas relativas. Durante el SSR, `InternalApiBackend` las envía por la red interna (`API_INTERNAL_URL`) sin cookies del visitante. Lo que el servidor ya pidió viaja en el HTML y el navegador no lo repite; solo se permite para `/api/v1/public/`.
- Metadatos con `pageSeo`: título, descripción, canonical, Open Graph y JSON-LD. Una página sin dirección canónica sale con `noindex`. Las direcciones absolutas usan `PUBLIC_BASE_URL`, nunca la cabecera `Host`.
- Angular valida el encabezado `Host` contra la lista de hosts permitidos (protección SSRF): `localhost` en desarrollo, `NG_ALLOWED_HOSTS=SITE_DOMAIN` en producción.
- Estilos: Tailwind 4 con tokens de [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) como variables CSS (`shared/styles/tokens.css`). Las utilidades leen variables, así el tema de una marca cambia sin recompilar.
- **Estructura de la tienda:** todas las rutas cuelgan de `StoreLayout` (encabezado, contenido y pie), que antes carga `Site`: ajustes y marcas, una vez por visita. Si la API falla, la página sale con datos de respaldo.
- **Identidad de marca:** cada ruta declara en `data.brandOf` con qué marca se viste. `BrandContext` lo resuelve cuando la navegación ya tiene sus datos y `App` aplica las variables en `sp-root`: los colores ya vienen en el HTML del servidor. Una marca nueva no necesita código.
- **Archivos de la compilación:** las tipografías salen en `/assets/` (`outputPath.media` en `angular.json`), porque `/media/` es la ruta de las fotos en el gateway.
- Rutas privadas (cuenta, `/checkout`, `/pedido`) en `RenderMode.Client`, `no-store`, `no-referrer` y `noindex`: el servidor no ve datos del cliente. Una prueba exige que toda ruta de cuenta lo cumpla.
- **Carrito:** `Cart` guarda en `localStorage` (`sp-cart`, con versión) solo tipo, slug y cantidad. Se lee después del primer dibujo, nunca en el servidor. Nombres, precios y disponibilidad vienen siempre de `POST /public/orders/quote`.
- **Registro de un pedido:** `POST /public/orders` con `Idempotency-Key`. La clave se reserva en la misma transacción que crea el pedido, así dos envíos simultáneos terminan en uno solo. La respuesta se guarda cifrada 24 h para repetirla.
- **Enlace privado:** `/pedido#token`, con el token en la cabecera `Authorization` ([ADR-0009](adr/0009-enlace-privado-del-pedido.md)).
- `orders` lee productos y direcciones por `ProductDirectory` y `CustomerDirectory`. `brands` conoce los pedidos pendientes por la interfaz `BrandOrders`, que implementa `orders`: así no hay dependencias circulares.
- **Inicio del panel (F8).** `GET /api/v1/admin/orders/summary` requiere `analytics.read`. `OrderService` combina conteos de pedidos y pagos con los productos visibles de `ProductDirectory`. Solo devuelve cantidades. Los enlaces al detalle exigen además los permisos del módulo de destino.
- **Importación (F8).** `import_jobs` guarda la vista previa y `import_rows` o `import_photos` sus filas. Confirmar aplica cada fila en su propia transacción con `CatalogImport`, que usa los mismos servicios, permisos y auditoría que el panel. El ZIP de fotos espera en `media/imports/`, fuera de lo público y de los respaldos. `MultipartGuardFilter` limita el tamaño por ruta antes de leer el archivo.
- Formularios: campos accesibles (`sps-text-field`, `sps-text-area`, `sps-select-field`) y `Submission`, que evita el doble envío y reparte los errores de la API por campo.
- Imágenes: `sps-picture` elige formato y tamaño; en el panel, `spa-image-field` sube o elige una imagen.

## Volúmenes

| Volumen | Montaje | Nota |
| --- | --- | --- |
| `pg_data` | `/var/lib/postgresql` | PGDATA = `/var/lib/postgresql/18/docker` |
| `media_data` | backend `/app/media`; gateway solo `public/` (subpath, solo lectura) | `private/` nunca llega al gateway |
| `caddy_data`, `caddy_config` | gateway | Certificados |
| `maven_cache`, `node_modules`, `npm_cache` | solo dev/test | Regenerables |
