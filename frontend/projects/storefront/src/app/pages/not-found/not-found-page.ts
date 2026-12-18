import { Component, RESPONSE_INIT, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';

/** Página inexistente: responde con un 404 real durante el SSR (requisito SEO) y no se indexa. */
@Component({
  selector: 'sp-not-found-page',
  imports: [RouterLink],
  template: `
    <main class="min-h-dvh flex flex-col items-center justify-center gap-4 px-6 text-center">
      <p class="text-sm font-medium text-secondary-strong">Error 404</p>
      <h1 class="text-3xl font-semibold text-primary">No encontramos esta página</h1>
      <p class="text-ink-muted">Puede que el enlace haya cambiado o ya no exista.</p>
      <a routerLink="/" class="rounded-brand bg-primary px-5 py-2.5 font-medium text-white hover:bg-primary-strong">
        Volver al inicio
      </a>
    </main>
  `,
})
export class NotFoundPage {
  constructor() {
    const response = inject(RESPONSE_INIT, { optional: true });
    if (response) {
      response.status = 404;
    }
    inject(Title).setTitle('Página no encontrada | Salud Plena Bolivia');
    inject(Meta).updateTag({ name: 'robots', content: 'noindex' });
  }
}
