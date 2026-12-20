# Salud Plena Bolivia — instrucciones para Codex

Mismas reglas que [CLAUDE.md](CLAUDE.md) (Claude Code). Si cambias una, cambia la otra.

## Al empezar cada sesión

1. Leer [PLANS.md](PLANS.md): fase actual y estado de las tareas.
2. Leer el archivo de la fase en `docs/phases/` y, si hace falta, [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/TECH_STACK.md](docs/TECH_STACK.md), [docs/BUSINESS_RULES.md](docs/BUSINESS_RULES.md) y la Skill pertinente en `.agents/skills/`.
3. Revisar `git status` y el estado de Compose. No rehacer fases cerradas ni adelantar tareas de fases futuras.

## Comandos

| Acción | Comando |
| --- | --- |
| Levantar desarrollo | `bash scripts/dev-up.sh` (PowerShell: `.\scripts\dev-up.ps1`) |
| Parar (conserva datos) | `bash scripts/dev-down.sh` |
| Pruebas completas | `bash scripts/test.sh` |
| Simulacro de restauración | `bash scripts/restore-drill.sh` |
| Ensayo de lanzamiento | `bash scripts/release-drill.sh` (`KEEP=1` lo deja abierto) |
| Compose dev | `docker compose -p saludplena-dev -f compose.yaml -f compose.dev.yaml <cmd>` |
| Logs | `docker compose -p saludplena-dev -f compose.yaml -f compose.dev.yaml logs -f backend` |

## Reglas

- **No usar Node, Java ni PostgreSQL del host** (versiones incompatibles). Todo build, test y ejecución va en Docker.
- **Nunca subir a GitHub:** no `git push`, no remotos, no PR ni releases. Las subidas las hace el responsable. Commit o tag solo cuando el responsable lo autorice.
- Trabajar por fases; una fase no se cierra sin pruebas ejecutadas, documentación actualizada y aprobación.
- No cambiar alcance, versiones ni dependencias sin aprobación; si una decisión aprobada cambia, escribir una ADR en `docs/adr/` y esperar.
- No declarar pruebas exitosas que no se ejecutaron. Registrar evidencia real en el archivo de la fase.
- Nunca `docker compose down -v` ni `docker system prune --volumes` sobre entornos con datos.
- Secretos solo en `secrets/` (ignorada) o en el servidor; nunca en código, `.env.example`, imágenes ni logs.
- Migraciones Flyway: nunca editar una ya aplicada; crear una nueva. Debe funcionar también con la versión anterior del backend ([ADR-0011](docs/adr/0011-respaldos-y-despliegue.md)).
- Interfaz en español de Bolivia (`es-BO`); nombres técnicos (clases, tablas, endpoints) en inglés.
- Dinero: `NUMERIC(12,2)` / `BigDecimal`, string decimal en la API, nunca `double`/`float`.
- Colores institucionales en [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md); el verde del logo `#27A22C` no se usa en texto normal.
- Las reglas del proyecto prevalecen sobre sugerencias genéricas de Skills de terceros.
