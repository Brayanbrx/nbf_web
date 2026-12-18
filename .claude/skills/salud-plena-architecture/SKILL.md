---
name: salud-plena-architecture
description: Use when adding a backend module, endpoint, migration, Compose service or frontend project to Salud Plena, or when changing project structure. Covers module boundaries, API conventions, Flyway rules and required tests.
---

# Arquitectura de Salud Plena

Lee primero `docs/ARCHITECTURE.md` y la fase actual en `docs/phases/`.

## Antes de escribir código

1. Ubica el módulo (`bo.saludplena.<modulo>`). Si no existe en la tabla de ARCHITECTURE.md, propón el cambio y espera aprobación.
2. Define: caso de uso, entidad/estado, migración, endpoint, permiso (desde F2), pantalla y pruebas.

## Reglas

- Un módulo usa el **servicio** de otro, nunca su repositorio ni sus tablas (lo comprueba `ArchitectureTest`).
- Reglas de negocio en la entidad o el servicio; el controlador solo traduce HTTP ↔ DTO.
- Interfaz solo si hay algo externo detrás (SMTP, WhatsApp, almacenamiento, pasarela).
- DTO por operación; nunca serializar entidades JPA; paginación `page` base 0, `size` 24 (máx. 100).
- Errores: lanzar excepciones que el `ApiExceptionHandler` convierta en Problem Details con `code` estable.
- Migraciones: `backend/src/main/resources/db/migration/V<n>__<descripcion>.sql`. Nunca editar una aplicada. El backend solo valida; las aplica el job `migration`.
- Tiempo: `TIMESTAMPTZ` en UTC; presentación en `America/La_Paz`.
- Frontend: lo compartido va en `projects/shared` y nunca importa nada del panel.

## Definición de terminado

- `./scripts/test.sh` en verde (unitarias, integración con PostgreSQL real, build, E2E).
- `docs/api/openapi.yaml` regenerado si cambió la API.
- Evidencia real en `docs/phases/FNN.md` y estado en `PLANS.md`.
