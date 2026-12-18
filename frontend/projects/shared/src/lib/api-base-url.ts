import { InjectionToken } from '@angular/core';

/**
 * Prefijo de las llamadas a la API.
 * - Navegador: cadena vacía, se usan rutas relativas `/api/v1/...` (mismo origen detrás del gateway).
 * - SSR: URL interna del backend en la red de Docker (p. ej. `http://backend:8080`).
 */
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => '',
});
