import {
  provideHttpClient,
  withFetch,
  withInterceptors,
  withNoXsrfProtection,
} from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideBrowserGlobalErrorListeners,
  provideEnvironmentInitializer,
} from '@angular/core';
import {
  provideClientHydration,
  withEventReplay,
  withHttpTransferCacheOptions,
} from '@angular/platform-browser';
import {
  TitleStrategy,
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
} from '@angular/router';
import { CSRF_URL, csrfInterceptor } from 'shared';
import { accountInterceptor } from './account/account.interceptor';
import { routes } from './app.routes';
import { BrandContext } from './core/brand-context';
import { SiteTitleStrategy } from './core/site';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
    ),
    { provide: TitleStrategy, useClass: SiteTitleStrategy },
    // Escucha al enrutador desde la primera navegación.
    provideEnvironmentInitializer(() => void inject(BrandContext)),
    // withFetch: obligatorio para SSR.
    provideHttpClient(
      withFetch(),
      withNoXsrfProtection(),
      withInterceptors([accountInterceptor, csrfInterceptor]),
    ),
    { provide: CSRF_URL, useValue: '/api/v1/customer/auth/csrf' },
    // La caché de transferencia evita repetir en el navegador lo que ya pidió el servidor. Solo pasa la API
    // pública (aunque responda «no-store»: es la misma visita). Los datos del cliente nunca van por ahí:
    // además de este filtro, sus rutas son RenderMode.Client y no se ejecutan en el servidor.
    provideClientHydration(
      withEventReplay(),
      withHttpTransferCacheOptions({
        includeNonCacheableRequests: true,
        filter: (request) => request.url.startsWith('/api/v1/public/'),
      }),
    ),
  ],
};
