# ADR-0001 — Proyecto nuevo en monorepo

**Estado:** Propuesta · **Fecha:** 2026-12-17 · **Fase:** F0.01

## Contexto

El plan pide decidir entre reutilizar un repositorio previo o empezar uno nuevo. La carpeta de trabajo solo contiene el plan v4.0 y el logo; no es un repositorio Git. El stack objetivo (Angular 22, Spring Boot 4.2, Java 25, PostgreSQL 18) es reciente, y el plan prohíbe reutilizar dependencias anteriores sin auditar su compatibilidad.

## Decisión

Crear un **monorepo nuevo** en `salud-plena-2027/` con la estructura del plan (`backend/`, `frontend/projects/{storefront,admin,shared}`, `infrastructure/`, `docs/`, Compose por entorno). El repositorio previo, si existe, solo se consulta como referencia funcional; no se copia código ni dependencias sin revisión explícita.

## Consecuencias

- Las versiones se fijan desde cero en F1.02 sin arrastrar deuda de migraciones mayores.
- Se pierde el código ya escrito, si lo hubiera; se compensa con la planificación por fases.
- El historial Git empieza en F1.01. El remoto propuesto es GitHub privado (D-51).

## Alternativas descartadas

- **Reutilizar el repositorio previo:** exigiría migrar varias versiones mayores a la vez y auditar cada dependencia, con más riesgo que empezar limpio.
