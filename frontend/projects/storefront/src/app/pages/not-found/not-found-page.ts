import { Component, RESPONSE_INIT, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { pageSeo } from '../../core/seo';

/** Página inexistente: responde con un 404 real durante el SSR (requisito SEO) y no se indexa. */
@Component({
  selector: 'sp-not-found-page',
  imports: [RouterLink],
  template: `
    <div class="wrap py-16 sm:py-24">
      <h1 class="text-headline font-bold text-primary">No encontramos esta página</h1>
      <p class="mt-4 max-w-prose text-lg text-ink-muted">
        Puede que el enlace haya cambiado o que el producto ya no se venda.
      </p>
      <p class="mt-8 flex flex-wrap gap-3">
        <a routerLink="/productos" class="btn btn-primary">Ver productos</a>
        <a routerLink="/" class="btn btn-secondary">Ir al inicio</a>
      </p>
    </div>
  `,
})
export class NotFoundPage {
  constructor() {
    const response = inject(RESPONSE_INIT, { optional: true });
    if (response) {
      response.status = 404;
    }
    pageSeo(() => ({ title: 'Página no encontrada' }));
  }
}
