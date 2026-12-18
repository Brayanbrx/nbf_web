import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Las páginas públicas se renderizan en el servidor en cada petición (datos vivos de la API).
 * Las rutas privadas (carrito, cuenta, pedido) serán RenderMode.Client cuando existan (F2/F6).
 */
export const serverRoutes: ServerRoute[] = [
  {
    path: '**',
    renderMode: RenderMode.Server,
  },
];
