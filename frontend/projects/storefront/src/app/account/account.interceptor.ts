import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { Account } from './account';

/** Sesión vencida o cerrada en otro equipo mientras se usa la cuenta: pasa por el acceso y regresa. */
export const accountInterceptor: HttpInterceptorFn = (req, next) => {
  const isAccountRequest =
    req.url.startsWith('/api/v1/customer/') &&
    !req.url.startsWith('/api/v1/customer/auth/') &&
    !(req.method === 'GET' && req.url === '/api/v1/customer/me');
  if (!isAccountRequest) {
    return next(req);
  }
  const account = inject(Account);
  const router = inject(Router);
  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        account.clear();
        void router.navigate(['/iniciar-sesion'], { queryParams: { volver: router.url } });
      }
      return throwError(() => error);
    }),
  );
};
