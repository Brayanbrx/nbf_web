# Salud Plena Bolivia — instrucciones para Claude Code

> Versión preliminar creada en F0. F1.01 la completa con comandos de build/test y la sincroniza con `AGENTS.md`.

## Al empezar cada sesión

1. Leer [PLANS.md](PLANS.md) para conocer la fase actual y el estado de las tareas.
2. Leer el archivo de la fase en `docs/phases/` y, si hace falta, la sección correspondiente del [Plan v4.0](Plan%20Salud%20Plena%20v4.0.md).
3. No rehacer fases cerradas ni avanzar a tareas de fases futuras.

## Reglas

- Trabajar por fases. Una fase no se cierra sin pruebas ejecutadas, documentación actualizada y aprobación del responsable.
- **No usar Node, Java ni PostgreSQL del host** (son versiones incompatibles). Todo build, test y ejecución va en Docker Compose.
- No cambiar alcance, versiones ni dependencias sin aprobación; si una decisión aprobada cambia, escribir una ADR en `docs/adr/` y esperar.
- No declarar pruebas exitosas que no se ejecutaron. Registrar evidencia real en el archivo de la fase.
- No commitear secretos (`.env`, `secrets/`). Commit o tag solo cuando el responsable lo autorice.
- **Nunca subir a GitHub:** no ejecutar `git push`, no añadir remotos, no crear PR ni releases. Las subidas las hace el responsable.
- Interfaz en español de Bolivia (`es-BO`); nombres técnicos (clases, tablas, endpoints) en inglés.
- Dinero: `NUMERIC(12,2)` / `BigDecimal`, string decimal en la API, nunca `double`/`float`.
- Colores institucionales: ver [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md). El verde del logo `#27A22C` no se usa en texto normal.
