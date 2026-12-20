import { DOCUMENT, InjectionToken, inject } from '@angular/core';

/**
 * Origen público para las direcciones absolutas (canonical, Open Graph, datos estructurados). En el
 * servidor sale de la configuración y no de la cabecera Host, que la envía el cliente.
 */
export const SITE_ORIGIN = new InjectionToken<string>('SITE_ORIGIN', {
  providedIn: 'root',
  factory: () => inject(DOCUMENT).location.origin,
});
