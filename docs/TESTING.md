# Pruebas

Todo se ejecuta en contenedores con `./scripts/test.sh` (o `.\scripts\test.ps1`), igual en local y en CI. Reportes en `test-reports/`.

| Nivel | Herramienta | Dónde | Qué cubre hoy (F1) |
| --- | --- | --- | --- |
| Unitarias backend (`*Test`) | JUnit 6 + ArchUnit | `backend/src/test` | Reglas de arquitectura, prototipo XLSX (POI) |
| Integración backend (`*IT`) | Spring Boot Test + PostgreSQL 18 real | `backend/src/test` | Health, Problem Details, request ID, migración y extensiones, contrato OpenAPI |
| Unitarias frontend | Vitest (builder `@angular/build:unit-test`) | `frontend/projects/*/src` | Servicio de estado (SSR vs navegador), portada, panel |
| Build de producción | Angular CLI | contenedor `frontend-tests` | SSR de la tienda y CSR del panel |
| Infraestructura | `scripts/test.sh` | proyecto `saludplena-test` | Sin puertos publicados, usuario runtime sin DDL, migración aplicada por el job |
| E2E / smoke | Playwright 1.66 (Chromium, Firefox, WebKit, móvil) | `e2e/` | HTML SSR sin JS, hidratación, 404 real, API same-origin, cabeceras, panel y fallback SPA |

## Base de datos en pruebas

- `scripts/test.sh` levanta una base **desechable en memoria** (tmpfs) en el proyecto `saludplena-test` y pasa `TEST_DB_URL` a las pruebas. No se monta el socket de Docker en ningún contenedor.
- Si `TEST_DB_URL` no está definida (p. ej. desde un IDE con Docker), las pruebas usan Testcontainers con la misma imagen `postgres:18.7-trixie`.
- Fixtures: solo datos sintéticos. Prohibido usar datos reales de clientes o del catálogo en pruebas.

## Reglas

- Una prueba que no se ejecutó no se declara aprobada. La evidencia de cada fase se registra en `docs/phases/FNN.md`.
- Cada endpoint nuevo añade casos 401/403/éxito/conflicto según la matriz de seguridad (desde F2).
