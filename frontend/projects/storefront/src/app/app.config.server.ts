import { HttpBackend } from '@angular/common/http';
import { ApplicationConfig, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { InternalApiBackend } from './core/internal-api-backend';
import { SITE_ORIGIN } from './core/site-origin';

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    { provide: HttpBackend, useClass: InternalApiBackend },
    {
      provide: SITE_ORIGIN,
      useFactory: () => process.env['PUBLIC_BASE_URL'] ?? 'https://localhost:8443',
    },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
