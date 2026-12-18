import { provideHttpClient, withFetch } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    // withFetch: obligatorio para SSR. La caché de transferencia evita repetir en el navegador
    // las peticiones GET públicas ya hechas en el servidor (nunca datos privados: F2/F6).
    provideHttpClient(withFetch()),
    provideClientHydration(withEventReplay()),
  ],
};
