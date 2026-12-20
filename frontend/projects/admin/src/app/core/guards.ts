import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Session } from './session';

export const sessionGuard: CanActivateFn = async (_route, state) => {
  const router = inject(Router);
  const profile = await inject(Session).current();
  if (!profile) {
    return router.createUrlTree(['/iniciar-sesion'], {
      queryParams: state.url === '/' ? {} : { volver: state.url },
    });
  }
  return profile.mustChangePassword ? router.createUrlTree(['/cambiar-contrasena']) : true;
};

/** Pantalla del cambio obligatorio: solo con una contraseña temporal. */
export const passwordChangeGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const profile = await inject(Session).current();
  if (!profile) {
    return router.createUrlTree(['/iniciar-sesion']);
  }
  return profile.mustChangePassword ? true : router.createUrlTree(['/']);
};

export function permissionGuard(...permissions: string[]): CanActivateFn {
  return async () => {
    const router = inject(Router);
    const session = inject(Session);
    await session.current();
    return session.has(...permissions) ? true : router.createUrlTree(['/sin-acceso']);
  };
}
