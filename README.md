# Salud Plena Bolivia

E-commerce multimarca de suplementos, cuidado personal y bienestar: catálogo compartido, landings con identidad propia por marca, carrito y compra por WhatsApp con pago por QR. Documento maestro: [Plan Salud Plena v4.0](Plan%20Salud%20Plena%20v4.0.md). Estado por fases: [PLANS.md](PLANS.md).

## Requisitos del equipo

Solo **Git** y **Docker** con el plugin Compose (Docker Desktop con WSL2 en Windows, o Docker Engine en Linux). Java, Maven, Node, npm y PostgreSQL se ejecutan dentro de contenedores.

> No uses el Node ni el Java instalados en tu equipo para este proyecto: las versiones del stack son otras (Node 24.24.0, Java 25) y todo está preparado para correr en Docker.

## Arranque rápido

```bash
./scripts/dev-up.sh        # Git Bash, WSL2 o Linux
.\scripts\dev-up.ps1       # PowerShell
```

La primera vez crea los secretos locales en `secrets/`, construye las imágenes y descarga dependencias (varios minutos). Después:

| Servicio | URL |
| --- | --- |
| Tienda (SSR) | https://localhost:8443/ |
| Panel | https://localhost:8443/admin/ |
| API | https://localhost:8443/api/v1/public/system/health |
| Swagger UI (solo dev) | https://localhost:8443/api/swagger-ui.html |
| Correos capturados (Mailpit) | https://localhost:8443/mailpit/ |
| Adminer (opcional) | http://127.0.0.1:8081 (ver abajo) |

El certificado HTTPS local lo emite la CA interna de Caddy, así que el navegador mostrará un aviso. Puedes aceptarlo, o confiar en la CA local (ver *Solución de problemas*). Todo queda ligado a `127.0.0.1`, así que nada es accesible desde otros equipos de la red.

## Comandos habituales

Prefijo común (alias recomendado):

```bash
alias dc='docker compose -p saludplena-dev -f compose.yaml -f compose.dev.yaml'
```

| Acción | Comando |
| --- | --- |
| Ver estado | `dc ps` |
| Logs de un servicio | `dc logs -f backend` (o `storefront`, `admin`, `gateway`, `db`) |
| Reiniciar un servicio | `dc restart backend` |
| Parar todo (conserva datos) | `./scripts/dev-down.sh` |
| Adminer | `dc --profile tools up -d adminer` |
| Consola SQL | `dc exec db psql -U postgres -d saludplena` |
| Enviar correo de prueba | `curl -k -X POST https://localhost:8443/api/v1/dev/mail/test` |
| Pruebas completas | `./scripts/test.sh` (o `.\scripts\test.ps1`) |

**Nunca** uses `docker compose down -v` ni `docker system prune --volumes` en desarrollo: borran la base de datos y las imágenes subidas.

## Recarga en caliente

- **Frontend:** `ng serve` vigila los archivos por sondeo (los bind mounts de Windows no notifican cambios). Al guardar un componente, el navegador se actualiza solo.
- **Backend:** el contenedor recompila al detectar cambios en `backend/src` (sondeo cada 2 s) y Spring DevTools reinicia la aplicación en segundos. Si cambias el `pom.xml`, reinicia el servicio: `dc restart backend`.
- **Migraciones:** una migración nueva se aplica al recrear el job: `dc up -d migration` y después `dc restart backend`. Nunca edites una migración ya aplicada.

## Estructura

```text
backend/            Spring Boot 4.2 (Java 25), monolito modular. Dockerfile con targets dev/build/runtime (el job `migration` usa runtime con el perfil `migrate`)
frontend/           Workspace Angular 22: projects/storefront (SSR), projects/admin (CSR), projects/shared
e2e/                Pruebas E2E Playwright (se ejecutan en contenedor)
infrastructure/     Caddy (gateway), inicialización de PostgreSQL
scripts/            dev-up, dev-down, test, init-secrets (bash y PowerShell)
compose*.yaml       Base + un archivo por entorno (dev, test, prod, staging)
docs/               Arquitectura, stack, requisitos, ADR, fases
```

## Entornos

| Entorno | Comando base | Notas |
| --- | --- | --- |
| Desarrollo | `docker compose -p saludplena-dev -f compose.yaml -f compose.dev.yaml` | Código montado, recarga en caliente, Mailpit, Adminer opcional |
| Pruebas | `./scripts/test.sh` | Base en memoria, imágenes de ejecución reales, E2E |
| Producción | `docker compose -p saludplena-prod -f compose.yaml -f compose.prod.yaml` | Requiere `.env` con `SITE_DOMAIN` y `ACME_EMAIL` y secretos propios |
| Staging | `... -f compose.prod.yaml -f compose.staging.yaml` con proyecto `saludplena-staging` | `noindex`, datos sintéticos |

## Solución de problemas

| Síntoma | Causa probable y solución |
| --- | --- |
| `dev-up` se queda esperando al backend | La primera compilación descarga dependencias. Mira `dc logs -f backend`. El healthcheck espera hasta 5 minutos |
| El backend no arranca con `Validate failed: Migrations have failed validation` | Hay una migración nueva sin aplicar o se modificó una aplicada. Ejecuta `dc up -d migration`; si modificaste una aplicada, revierte el cambio y crea una nueva |
| Puerto 8443 u 8088 ocupado | Define `GATEWAY_HTTPS_PORT` / `GATEWAY_HTTP_PORT` en `.env` |
| Aviso de certificado en el navegador | Normal en local. Para confiar en la CA de Caddy: `dc cp gateway:/data/caddy/pki/authorities/local/root.crt caddy-local-root.crt` e impórtalo como "Entidad de certificación raíz de confianza" (no lo subas a Git) |
| Cambios del frontend no se reflejan | Comprueba `dc logs -f storefront`. El sondeo tarda ~1 s. Si persiste, `dc restart storefront` |
| Todo va lento en Windows | Los bind mounts desde `C:\` son más lentos que el sistema de archivos de WSL2. Si molesta, clona el repositorio dentro de WSL2 (`\\wsl$\...`) y ejecuta los scripts desde allí |
| `toomanyrequests` al construir | Límite de descargas anónimas de Docker Hub. Inicia sesión con `docker login` |

## Reglas del repositorio

- Secretos: solo en `secrets/` (ignorada por Git) o en el servidor. Nunca en `.env.example`, código ni imágenes.
- Versiones: fijadas en `docs/TECH_STACK.md`. Cambiarlas requiere aprobación.
- Las subidas a GitHub las hace el responsable del proyecto.
