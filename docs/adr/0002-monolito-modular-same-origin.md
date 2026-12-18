# ADR-0002 — Monolito modular y dos aplicaciones Angular bajo el mismo origen

**Estado:** Propuesta (recoge una decisión ya fijada en el plan) · **Fecha:** 2026-12-17

## Contexto

Una sola operación comercial con varias marcas, bajo tráfico inicial y un único VPS. Se necesita SEO para la tienda, un panel privado y sesiones con cookies seguras.

## Decisión

- **Backend:** un monolito modular Spring Boot (Spring MVC, no WebFlux) dividido por funcionalidad. Un módulo usa el servicio de otro, nunca sus tablas. Solo se crean interfaces cuando hay algo externo detrás (`CanalDePedido`, `MedioDePago`, `LectorDeCatalogo`, `AlmacenDeArchivos`). Nombres técnicos en inglés.
- **Frontend:** un workspace Angular con `storefront` (SSR híbrido), `admin` (CSR) y librería `shared`. El cliente nunca descarga código del panel. No hay una aplicación por marca: el tema lo resuelve `BrandThemeService`, también en SSR.
- **Mismo origen:** Caddy enruta `/api/` → backend, `/admin/` → panel, `/media/` → derivados públicos, resto → SSR. Así las cookies son host-only y CSRF es sencillo.

## Consecuencias

- Sin CORS en producción; un solo certificado y un solo dominio.
- El módulo `compartido` debe vigilarse para que no se convierta en un cajón de sastre; F1 añade una prueba de dependencias entre módulos (p. ej. ArchUnit o Spring Modulith).

## Alternativas descartadas

- Microservicios, multitenancy, una aplicación Angular por marca, JWT en `localStorage`.
