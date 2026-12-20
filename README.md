# Salud Plena Bolivia

E-commerce multimarca de suplementos, cuidado personal y bienestar: catálogo compartido, landings con identidad propia por marca, carrito y compra por WhatsApp con pago por QR. Documento maestro: [Plan Salud Plena v4.0](Plan%20Salud%20Plena%20v4.0.md). Estado por fases: [PLANS.md](PLANS.md).

## Requisitos del equipo

Solo **Git** y **Docker** con el plugin Compose (Docker Desktop con WSL2 en Windows, o Docker Engine en Linux). Java, Maven, Node, npm y PostgreSQL se ejecutan dentro de contenedores.

> No uses el Node ni el Java instalados en tu equipo para este proyecto: las versiones del stack son otras (Node 24.24.0, Java 25) y todo está preparado para correr en Docker.

## Arranque rápido

```bash
bash scripts/dev-up.sh     # Git Bash, WSL2 o Linux
.\scripts\dev-up.ps1       # PowerShell
```

La primera vez crea los secretos locales en `secrets/`, construye las imágenes y descarga dependencias (varios minutos). Después:

| Servicio | URL |
| --- | --- |
| Tienda (SSR) | https://localhost:8443/ |
| Panel | https://localhost:8443/admin/ |
| Marcas y apariencia | https://localhost:8443/admin/marcas |
| Contacto y datos del negocio | https://localhost:8443/admin/ajustes/sitio |
| Portada, pasos de compra y preguntas frecuentes | https://localhost:8443/admin/ajustes/textos |
| Reglas de pedidos y QR | https://localhost:8443/admin/ajustes/pedidos |
| Clientes del panel | https://localhost:8443/admin/clientes |
| Productos y Excel | https://localhost:8443/admin/productos |
| Combos del panel | https://localhost:8443/admin/combos |
| Respaldos | https://localhost:8443/admin/respaldos |
| API | https://localhost:8443/api/v1/public/system/health |
| Swagger UI (solo dev) | https://localhost:8443/api/swagger-ui.html |
| Correos capturados (Mailpit) | https://localhost:8443/mailpit/ |
| Adminer (opcional) | http://127.0.0.1:8081 (ver abajo) |

En Docker Desktop abre **Containers → saludplena-dev → gateway** y revisa la columna **Ports**. Caddy publica `127.0.0.1:8443 → 443` para HTTPS y `127.0.0.1:8088 → 80` para redirigir a HTTPS. La tienda, el panel, la API, Mailpit y PostgreSQL usan puertos internos. Los proyectos de pruebas funcionan en redes aisladas sin publicar esos puertos. Para ver los puertos efectivos de desarrollo, ejecuta `docker compose -p saludplena-dev -f compose.yaml -f compose.dev.yaml ps`.

### Primer acceso al panel

Entra en https://localhost:8443/admin/ con el usuario `admin` y la contraseña que está en `secrets/bootstrap_admin_password`. El panel te pedirá elegir otra. Ese archivo solo se usa mientras no exista ningún usuario.

Si ya tenías el entorno de F1, vuelve a ejecutar `dev-up`: crea los secretos nuevos y aplica las migraciones.

El certificado HTTPS local lo emite la CA interna de Caddy, así que el navegador mostrará un aviso. Puedes aceptarlo, o confiar en la CA local (ver *Solución de problemas*). Todo queda ligado a `127.0.0.1`, así que nada es accesible desde otros equipos de la red.

## Preparar el catálogo en local

La [guía de carga y traslado](docs/LOCAL.md) indica dónde editar los datos, cómo revisar una marca en borrador y cómo guardar una copia verificada fuera de Docker antes de cambiar de equipo.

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
| Parar todo (conserva datos) | `bash scripts/dev-down.sh` |
| Adminer | `dc --profile tools up -d adminer` |
| Consola SQL | `dc exec db psql -U postgres -d saludplena` |
| Enviar correo de prueba | `curl -k -X POST https://localhost:8443/api/v1/dev/mail/test` |
| Pruebas completas | `bash scripts/test.sh` (o `.\scripts\test.ps1`) |
| Simulacro de restauración | `bash scripts/restore-drill.sh` |
| Ensayo de lanzamiento | `bash scripts/release-drill.sh` |

**Nunca** uses `docker compose down -v` ni `docker system prune --volumes` en desarrollo: borran la base de datos y las imágenes subidas.

## Guardar tu información

Crea y **descarga** un respaldo en [Respaldos](https://localhost:8443/admin/respaldos) cada vez que cargues datos. Con ese archivo recuperas todo en tu equipo o lo pasas al servidor sin volver a cargarlo: [guía](docs/BACKUP_RECOVERY.md#en-tu-equipo).

## Recarga en caliente

- **Frontend:** `ng serve` vigila los archivos por sondeo (los bind mounts de Windows no notifican cambios). Al guardar un componente, el navegador se actualiza solo.
- **Backend:** el contenedor recompila al detectar cambios en `backend/src` (sondeo cada 2 s) y Spring DevTools reinicia la aplicación en segundos. Si cambias el `pom.xml`, reinicia el servicio: `dc restart backend`.
- **Migraciones:** una migración nueva se aplica al recrear el job: `dc up -d migration` y después `dc restart backend`. Nunca edites una migración ya aplicada.

## Estructura

```text
backend/            Spring Boot 4.2 (Java 25), monolito modular. Dockerfile con targets dev/build/runtime (el job `migration` usa runtime con el perfil `migrate`)
frontend/           Workspace Angular 22: projects/storefront (SSR), projects/admin (CSR), projects/shared
e2e/                Pruebas E2E Playwright (se ejecutan en contenedor)
infrastructure/     Caddy (gateway), PostgreSQL, respaldos (ops) y temporizadores del servidor
scripts/            dev-up, dev-down, test, init-secrets (bash y PowerShell); backup, restore, deploy, watch y simulacros (bash)
compose*.yaml       Base + un archivo por entorno (dev, test, prod, staging)
docs/               Arquitectura, stack, requisitos, ADR, fases
```

## Entornos

| Entorno | Comando base | Notas |
| --- | --- | --- |
| Desarrollo | `docker compose -p saludplena-dev -f compose.yaml -f compose.dev.yaml` | Código montado, recarga en caliente, Mailpit, Adminer opcional |
| Pruebas | `bash scripts/test.sh` | Base en memoria, imágenes de ejecución reales, E2E |
| Producción | `bash scripts/deploy.sh prod release.yaml` | Puesta en marcha y operación en [OPERATIONS.md](docs/OPERATIONS.md); respaldos e incidentes en [BACKUP_RECOVERY.md](docs/BACKUP_RECOVERY.md) |
| Staging | `bash scripts/deploy.sh staging release.yaml` | `noindex`, datos sintéticos |

## Solución de problemas

| Síntoma | Causa probable y solución |
| --- | --- |
| `dev-up` se queda esperando al backend | La primera compilación descarga dependencias. Mira `dc logs -f backend`. El healthcheck espera hasta 5 minutos |
| El backend no arranca con `Validate failed: Migrations have failed validation` | Hay una migración nueva sin aplicar o se modificó una aplicada. Ejecuta `dc up -d migration`; si modificaste una aplicada, revierte el cambio y crea una nueva |
| `Demasiados intentos` al entrar | Espera 15 minutos o reinicia el backend (`dc restart backend`): el contador está en memoria |
| Puerto 8443 u 8088 ocupado | Define `GATEWAY_HTTPS_PORT` / `GATEWAY_HTTP_PORT` en `.env` |
| Aviso de certificado en el navegador | Normal en local. Para confiar en la CA de Caddy: `dc cp gateway:/data/caddy/pki/authorities/local/root.crt caddy-local-root.crt` e impórtalo como "Entidad de certificación raíz de confianza" (no lo subas a Git) |
| Cambios del frontend no se reflejan | Comprueba `dc logs -f storefront`. El sondeo tarda ~1 s. Si persiste, `dc restart storefront` |
| Todo va lento en Windows | Los bind mounts desde `C:\` son más lentos que el sistema de archivos de WSL2. Si molesta, clona el repositorio dentro de WSL2 (`\\wsl$\...`) y ejecuta los scripts desde allí |
| `toomanyrequests` al construir | Límite de descargas anónimas de Docker Hub. Inicia sesión con `docker login` |

## Reglas del repositorio

- Secretos: solo en `secrets/` (ignorada por Git) o en el servidor. Nunca en `.env.example`, código ni imágenes.
- Versiones: fijadas en `docs/TECH_STACK.md`. Cambiarlas requiere aprobación.
- Las subidas a GitHub las hace el responsable del proyecto.
