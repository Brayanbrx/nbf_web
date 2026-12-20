import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { Session } from './session';

const OWN_HANDLING = ['/api/v1/auth/me', '/api/v1/auth/login', '/api/v1/auth/csrf'];

/** Reacciona a los cambios de acceso con el panel abierto: sesión vencida o revocada, permisos retirados. */
export const accessInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/') || OWN_HANDLING.includes(req.url)) {
    return next(req);
  }
  const session = inject(Session);
  const router = inject(Router);
  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        if (error.status === 401) {
          session.clear();
          void router.navigate(['/iniciar-sesion'], { queryParams: { volver: router.url } });
        } else if (error.status === 403 && error.error?.code === 'PASSWORD_CHANGE_REQUIRED') {
          void session.refresh().then(() => router.navigate(['/cambiar-contrasena']));
        } else if (error.status === 403 && error.error?.code === 'FORBIDDEN') {
          void session.refresh();
        }
      }
      return throwError(() => error);
    }),
  );
};
