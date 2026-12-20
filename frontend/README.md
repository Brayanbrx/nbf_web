# Frontend Salud Plena

Workspace Angular 22.3 con tres proyectos:

| Proyecto | Tipo | Ruta pública |
| --- | --- | --- |
| `projects/storefront` | Tienda con SSR híbrido e hidratación | `/` |
| `projects/admin` | Panel CSR (`baseHref: /admin/`) | `/admin/` |
| `projects/shared` | Librería compartida (modelos, servicios, tokens de diseño) | — |

Todo se ejecuta en Docker: ver el [README principal](../README.md). No ejecutes `npm` ni `ng` con el Node del host.

- Componentes y clases comunes: `projects/shared/src/lib` (campos, envío de formularios, diálogo, CSRF) y `projects/shared/styles/components.css`.
- Páginas nuevas del panel: ruta con `permissionGuard` en `app.routes.ts` y entrada en `layout/shell.ts`.
- Páginas privadas de la tienda: añadirlas también a `app.routes.server.ts` (sin SSR, sin caché).
- Tokens de diseño: `projects/shared/styles/tokens.css` (fuente: `docs/DESIGN_SYSTEM.md`).
- Activos de marca provisionales (derivados del PNG del logo hasta tener el SVG oficial): `projects/*/public/brand/`.
