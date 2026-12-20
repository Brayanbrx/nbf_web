import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Account } from './account';

export const accountGuard: CanActivateFn = async (_route, state) => {
  const router = inject(Router);
  return (await inject(Account).current())
    ? true
    : router.createUrlTree(['/iniciar-sesion'], { queryParams: { volver: state.url } });
};

/** Con la sesión abierta no tiene sentido registrarse ni entrar de nuevo. */
export const anonymousGuard: CanActivateFn = async () => {
  const router = inject(Router);
  return (await inject(Account).current()) ? router.createUrlTree(['/mi-cuenta']) : true;
};
