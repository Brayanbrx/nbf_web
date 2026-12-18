import { ApplicationConfig, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { API_BASE_URL } from 'shared';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    // Durante el SSR la API se consulta por la red interna de Docker, sin pasar por el gateway.
    // Nunca se reenvían cookies ni tokens del visitante en estas llamadas.
    { provide: API_BASE_URL, useFactory: () => process.env['API_INTERNAL_URL'] ?? 'http://backend:8080' },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
