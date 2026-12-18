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
- **Redes Docker:** `edge` (solo gateway publica puertos), `app` (gateway, tienda, panel, backend), `data` (interna: base, migraciones, backend), `mail` (interna, solo desarrollo).
- **Base de datos:** dos usuarios. `saludplena_migrator` es dueño del esquema y lo usa solo el job `migration` (la misma imagen del backend con el perfil `migrate`: aplica las migraciones y termina). `saludplena_app` tiene solo DML y lo usa el backend. El backend arranca Flyway en modo **validate**: si hay migraciones pendientes o modificadas, no arranca.

## Backend: monolito modular

Paquete raíz `bo.saludplena`. Un paquete por módulo funcional (nombres técnicos en inglés):

| Módulo | Responsabilidad | Fase |
| --- | --- | --- |
| `brands` | Marcas, temas, landings, moneda base y tipo de cambio | F3 |
| `catalog` | Productos, categorías, objetivos de bienestar, búsqueda | F3/F4 |
| `orders` | Solicitudes, cotizaciones, estados y pagos | F6/F7 |
| `imports` | Importación/exportación Excel | F8 |
| `backups` | Solicitudes y estado de respaldos | F9 |
| `content` | Ajustes del sitio, WhatsApp, QR, SEO, legales | F7/F8 |
| `users` | Personal, roles y permisos | F2 |
| `customers` | Cuentas de cliente opcionales | F2/F6 |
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

- Prefijo `/api/v1`; públicas en `/api/v1/public/**`; administrativas en `/api/v1/admin/**` (F2); cliente en `/api/v1/customer/**` (F2).
- Errores `application/problem+json` con `code`, `detail`, `fieldErrors` y `traceId`. El `traceId` es el `X-Request-Id` que genera el gateway; el valor que envía el cliente se descarta.
- Contrato: [api/openapi.yaml](api/openapi.yaml), generado por las pruebas de integración. Swagger UI solo en desarrollo (`/api/swagger-ui.html`).
- Actuator solo en el puerto interno 8081 (healthchecks de Docker); el gateway no lo enruta.

## Frontend

| Proyecto | Renderizado | Ruta | Imagen de ejecución |
| --- | --- | --- | --- |
| `storefront` | SSR híbrido + hidratación | `/` | Node (servidor Express empaquetado) |
| `admin` | CSR | `/admin/` | Caddy estático con fallback SPA |
| `shared` | Librería | — | Se resuelve desde el código fuente (`tsconfig` paths) |

- El SSR llama a la API por la red interna (`API_INTERNAL_URL`); el navegador, por rutas relativas. Token `API_BASE_URL` en `shared`.
- Angular valida el encabezado `Host` contra la lista de hosts permitidos (protección SSRF): `localhost` en desarrollo, `NG_ALLOWED_HOSTS=SITE_DOMAIN` en producción.
- Estilos: Tailwind 4 con tokens de [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) como variables CSS (`shared/styles/tokens.css`). Las utilidades leen variables, así el tema de una marca podrá cambiar sin recompilar (F5).
- Rutas privadas futuras (carrito, cuenta, pedido) en `RenderMode.Client`, `no-store` y `noindex`.

## Volúmenes

| Volumen | Montaje | Nota |
| --- | --- | --- |
| `pg_data` | `/var/lib/postgresql` | PGDATA = `/var/lib/postgresql/18/docker` |
| `media_data` | backend `/app/media`; gateway solo `public/` (subpath, solo lectura) | `private/` nunca llega al gateway |
| `caddy_data`, `caddy_config` | gateway | Certificados |
| `maven_cache`, `node_modules`, `npm_cache` | solo dev/test | Regenerables |
