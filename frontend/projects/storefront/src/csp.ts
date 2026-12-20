import { createHash } from 'node:crypto';

const INLINE_SCRIPT = /<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/gi;
/** JSON-LD y el estado de Angular son datos: el navegador no los ejecuta. */
const DATA = /type="application\/(?:ld\+)?json"/i;

/**
 * Política de contenido de una página. Los pocos scripts que Angular escribe dentro del HTML cambian según la
 * página, así que se permiten por su huella y no con «unsafe-inline». Los estilos sí: el tema de cada marca va
 * en atributos `style`.
 */
export function contentSecurityPolicy(html: string): string {
  const hashes = [...html.matchAll(INLINE_SCRIPT)]
    .filter(([, attributes]) => !DATA.test(attributes))
    .map(([, , code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`);
  return [
    "default-src 'self'",
    ["script-src 'self'", ...new Set(hashes)].join(' '),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}
