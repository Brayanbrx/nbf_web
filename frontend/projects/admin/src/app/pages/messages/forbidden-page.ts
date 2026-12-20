import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'spa-forbidden-page',
  imports: [RouterLink],
  template: `
    <h1 class="text-2xl font-semibold">No tienes acceso a esta sección</h1>
    <p class="mt-2 text-ink-muted">
      Tu rol no incluye este permiso. Pídelo a un administrador si lo necesitas.
    </p>
    <a routerLink="/" class="btn-link mt-2">Volver al inicio</a>
  `,
})
export class ForbiddenPage {}
