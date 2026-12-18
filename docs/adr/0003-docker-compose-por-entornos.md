# ADR-0003 — Todo en Docker Compose, con un archivo por entorno

**Estado:** Propuesta · **Fecha:** 2026-12-17

## Contexto

El host de desarrollo es Windows 11 con Docker Desktop (Engine 29.6.1, Compose v5.1.4, WSL2). El host tiene Node 22.15.0 y Java 21, ambos **incompatibles** con el stack objetivo (Angular 22 exige Node ≥ 22.22.3; el backend usa Java 25). El plan exige que el host solo necesite Git y Docker.

## Decisión

- Toda herramienta de build, test y ejecución corre en contenedores: `compose.yaml` (base), `compose.dev.yaml`, `compose.test.yaml`, `compose.staging.yaml`, `compose.prod.yaml`, cada uno con su nombre de proyecto (`saludplena-dev`, `-test`, …) y sus volúmenes.
- Redes `edge`, `app` y `data` (interna). Solo `gateway` publica puertos. Adminer y el capturador SMTP solo en `127.0.0.1` y en perfiles dev/tools.
- PostgreSQL 18 con volumen montado en `/var/lib/postgresql` (estructura nueva de la imagen oficial 18).
- Migraciones en un job `migration` con usuario DDL; el backend usa un usuario DML y `ddl-auto=validate`. (F1: el job usa la imagen del backend con el perfil `migrate`, no la imagen oficial de Flyway; ver TECH_STACK.md.)
- Scripts `scripts/dev-up`, `test`, `deploy`, `backup`, `restore` con equivalente PowerShell para Windows.

## Consecuencias

- El rendimiento de bind mounts en Windows puede ser lento: si los tiempos de recarga son malos, F1 evaluará trabajar desde el sistema de archivos de WSL2 y lo documentará.
- Nunca usar `docker compose down -v` ni `system prune --volumes` sobre volúmenes persistentes; el script de limpieza de test valida el nombre del proyecto.

## Alternativas descartadas

- Instalar el stack en el host (versiones incompatibles, no reproducible), Kubernetes (fuera de alcance).
