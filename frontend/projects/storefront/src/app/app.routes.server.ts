import { RenderMode, ServerRoute } from '@angular/ssr';

/** Páginas privadas: el servidor solo entrega el esqueleto, sin datos, sin caché y sin indexar. */
const PRIVATE_PATHS = [
  'registro',
  'iniciar-sesion',
  'verificar-correo',
  'recuperar-contrasena',
  'restablecer-contrasena',
  'mi-cuenta',
  'mi-cuenta/pedidos',
  'mi-cuenta/pedidos/:id',
  'checkout',
  'pedido',
];

/** Las páginas públicas se renderizan en el servidor en cada petición (datos vivos de la API). */
export const serverRoutes: ServerRoute[] = [
  ...PRIVATE_PATHS.map((path): ServerRoute => ({
    path,
    renderMode: RenderMode.Client,
    headers: {
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })),
  {
    path: '**',
    renderMode: RenderMode.Server,
  },
];
