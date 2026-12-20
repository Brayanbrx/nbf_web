import { DATE_PIPE_DEFAULT_OPTIONS, registerLocaleData } from '@angular/common';
import {
  provideHttpClient,
  withFetch,
  withInterceptors,
  withNoXsrfProtection,
} from '@angular/common/http';
import localeEsBo from '@angular/common/locales/es-BO';
import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { CSRF_URL, csrfInterceptor } from 'shared';
import { routes } from './app.routes';
import { accessInterceptor } from './core/access.interceptor';

registerLocaleData(localeEsBo);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    // csrfInterceptor reemplaza la protección integrada: además pide la cookie cuando falta.
    provideHttpClient(
      withFetch(),
      withNoXsrfProtection(),
      withInterceptors([accessInterceptor, csrfInterceptor]),
    ),
    { provide: CSRF_URL, useValue: '/api/v1/auth/csrf' },
    { provide: LOCALE_ID, useValue: 'es-BO' },
    // Bolivia no cambia de hora: UTC-4 todo el año.
    {
      provide: DATE_PIPE_DEFAULT_OPTIONS,
      useValue: { timezone: '-0400', dateFormat: 'dd/MM/yyyy HH:mm' },
    },
  ],
};
