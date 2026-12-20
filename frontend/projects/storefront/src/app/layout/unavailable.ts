import { Component, DOCUMENT, RESPONSE_INIT, inject } from '@angular/core';

/** La API no respondió. Durante el SSR contesta 503, para que los buscadores vuelvan más tarde. */
@Component({
  selector: 'sp-unavailable',
  template: `
    <div class="card mx-auto max-w-xl space-y-4 text-center" role="alert">
      <h1 class="text-title font-bold">No pudimos cargar esta página</h1>
      <p class="text-ink-muted">Es un problema temporal. Intenta nuevamente en unos minutos.</p>
      <button type="button" class="btn btn-primary" (click)="reload()">Reintentar</button>
    </div>
  `,
})
export class Unavailable {
  private readonly document = inject(DOCUMENT);

  constructor() {
    const response = inject(RESPONSE_INIT, { optional: true });
    if (response) {
      response.status = 503;
    }
  }

  protected reload(): void {
    this.document.location.reload();
  }
}
