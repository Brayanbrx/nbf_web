import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { Site } from '../../core/site';

/** Con una sola marca publicada no hay nada que elegir: se abre su página. */
export const singleBrandGuard: CanActivateFn = async () => {
  const site = inject(Site);
  const router = inject(Router);
  await site.load();
  const path = site.brandsPath();
  return path === '/marcas' || new RedirectCommand(router.parseUrl(path), { replaceUrl: true });
};
