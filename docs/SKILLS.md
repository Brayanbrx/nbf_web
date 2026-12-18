# Inventario de Skills y herramientas de agente

Regla del plan: se revisa cada `SKILL.md` y sus scripts **antes** de instalar; nada de colecciones masivas; las reglas del proyecto prevalecen sobre las de terceros.

## Skills propias del proyecto (instaladas)

Fuente canónica: `.claude/skills/` (Claude Code). Copia para Codex en `.agents/skills/`, generada con `./scripts/sync-skills.sh` después de cada cambio.

| Skill | Cuándo se usa | Origen | Estado |
| --- | --- | --- | --- |
| `salud-plena-architecture` | Módulos, endpoints, migraciones, servicios Compose | Escrita en F1 | Instalada |
| `salud-plena-brand` | Marcas, temas, landings, tipo de cambio | Escrita en F1 | Instalada |
| `salud-plena-commerce` | Catálogo, carrito, pedidos, pagos, combos | Escrita en F1 | Instalada |
| `salud-plena-customer` | Cuentas, checkout, historial | Escrita en F1 | Instalada |
| `salud-plena-security-review` | Antes de cerrar fases; autenticación, permisos, archivos | Escrita en F1 | Instalada |

## Skills de terceros previstas por el plan (NO instaladas)

No se instalan hasta que el responsable apruebe cada una, tras revisar su contenido, licencia y revisión exacta (commit). `npx skills add` descarga y ejecuta código externo, por eso no se ejecuta automáticamente.

| Skill | Repositorio | Fase en la que aporta | Estado |
| --- | --- | --- | --- |
| Angular (`angular-developer`, `angular-new-app`) | https://github.com/angular/skills | F2–F5 | Pendiente de revisión |
| Spring Boot (`spring-boot`) | https://github.com/sivaprasadreddy/sivalabs-agent-skills | F2 | Pendiente de revisión |
| PostgreSQL Best Practices | https://github.com/supabase/agent-skills | F3–F4 | Pendiente de revisión |
| Web Quality (SEO y rendimiento) | https://github.com/addyosmani/web-quality-skills | F5, F10 | Pendiente de revisión |
| Playwright CLI | https://playwright.dev/agent-cli/skills | F6+ | Pendiente de revisión |
| Docker Skills | por identificar (repositorio y licencia) | — | Pendiente de identificar |
| Impeccable (diseño) | disponible como plugin en el entorno del responsable | F5 | Disponible fuera del repo |

Al aprobar una: registrar aquí el commit exacto, la licencia y el destino, y revisar que no contradiga `CLAUDE.md`/`AGENTS.md`.

## Context7 (MCP)

Documentación actualizada de APIs para los agentes. Se configura **en el entorno de cada agente**, no en el repositorio, y su clave (si se usa) nunca se versiona. Guía oficial: https://github.com/upstash/context7. Estado: **pendiente**, lo configura el responsable en su Claude Code/Codex.
